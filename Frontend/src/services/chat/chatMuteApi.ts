import { apiClient } from '@/services/api/apiClient';
import { storageService } from '@/services/storage/storageService';

export type MuteDuration = 'EIGHT_HOURS' | 'ONE_WEEK' | 'ALWAYS';

export interface MuteStatus {
  targetId: string;
  isMuted: boolean;
  mutedUntil?: string | null;
}

const STORAGE_MUTES_KEY = 'chat_active_mutes_map';

/** setTimeout cannot hold more than ~24.8 days; re-arm after this when an expiry is further out. */
const MAX_TIMER_MS = 24 * 60 * 60 * 1000;

/**
 * Older servers serialise the flag as "muted" (Lombok + Jackson naming); newer ones as "isMuted".
 * Reading only "isMuted" made every status look unmuted, which hid the Unmute option.
 */
type ServerMuteStatus = Omit<MuteStatus, 'isMuted'> & { isMuted?: boolean; muted?: boolean };
const readIsMuted = (status?: ServerMuteStatus | null): boolean =>
  Boolean(status && (status.isMuted ?? status.muted));
const toMuteStatus = (status: ServerMuteStatus): MuteStatus => ({
  targetId: status.targetId,
  isMuted: readIsMuted(status),
  mutedUntil: status.mutedUntil ?? null,
});

/** Normalised mute key: last 10 digits for phone numbers, the id itself otherwise (group ids). */
function normalizeKey(id?: string | null): string {
  if (!id) return '';
  const trimmed = id.trim();
  if (/^\+?\d{7,15}$/.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
  }
  return trimmed;
}

/**
 * Epoch ms of a mute expiry. The server sends an absolute instant ("...Z"); older servers sent a
 * zone-less local date-time, which is read as device-local time as before.
 */
function parseUntil(until: string): number {
  return Date.parse(until);
}

/** Device-side expiry shown until the server's exact one arrives; null means "always". */
function estimateMutedUntil(duration: MuteDuration): string | null {
  const hours = duration === 'EIGHT_HOURS' ? 8 : duration === 'ONE_WEEK' ? 24 * 7 : null;
  return hours === null ? null : new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

/**
 * The id a conversation is muted under: the group id for groups (that is what the server checks
 * before sending a group push, and the `chatId` of group pushes), the phone number otherwise.
 */
export function muteTargetFor(conversation: {
  isGroup?: boolean;
  groupId?: string;
  mobileNumber?: string;
  id?: string;
}): string {
  if (conversation.isGroup) {
    return conversation.groupId || (conversation.id || '').replace(/^group-/, '');
  }
  return conversation.mobileNumber || conversation.id || '';
}

class ChatMuteApi {
  /** key -> expiry (ISO string) or null for "always". */
  private localMuteCache: Map<string, string | null> = new Map();
  private loadPromise: Promise<void> | null = null;
  private listeners: Set<() => void> = new Set();
  private expiryTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * Bumped by every local mute/unmute/clear. A server read (sync / status) that started before a
   * local change must not overwrite it with the state from before that change.
   */
  private changeSeq = 0;

  constructor() {
    // Load the persisted mutes immediately, so checks made right after start-up (foreground
    // notifications, list icons) already know which chats are muted, even offline.
    this.ready().catch(() => {});
  }

  /**
   * Notified whenever the local mute state changes (mute, unmute, status refresh, sync, expiry), so
   * lists that render mute icons can update without re-rendering on every unrelated change.
   */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Resolves once the persisted mute list has been loaded into memory. */
  ready(): Promise<void> {
    if (!this.loadPromise) {
      this.loadPromise = (async () => {
        try {
          const raw = await storageService.getItem(STORAGE_MUTES_KEY);
          if (!raw) return;
          const parsed: Record<string, string | null> = JSON.parse(raw);
          const now = Date.now();
          Object.entries(parsed).forEach(([key, until]) => {
            // Entries set meanwhile (mute/sync before the load finished) are newer: keep them.
            if (this.localMuteCache.has(key)) return;
            if (until === null || parseUntil(until) > now) {
              this.localMuteCache.set(key, until);
            }
          });
          this.onCacheChanged(false);
        } catch {
          // Corrupt or unavailable storage: start with no local mutes; the next sync repairs it.
        }
      })();
    }
    return this.loadPromise;
  }

  isChatMutedLocally(targetId?: string | null): boolean {
    const key = normalizeKey(targetId);
    if (!key) return false;
    const until = this.localMuteCache.get(key);
    if (until === undefined) return false;
    if (until === null) return true; // Always
    return parseUntil(until) > Date.now();
  }

  /**
   * Optimistic: the chat shows as muted (icons, banners, local notification checks) at once, with
   * an expiry estimated on the device, then the server's exact expiry replaces it. If the server
   * refuses, the previous state comes back (unless another mute change happened meanwhile) and the
   * error is rethrown so the caller can tell the user.
   */
  async muteChat(targetId: string, duration: MuteDuration = 'EIGHT_HOURS'): Promise<MuteStatus> {
    const key = normalizeKey(targetId);
    const seq = await this.applyLocal(key, estimateMutedUntil(duration));
    try {
      const res = toMuteStatus(
        await apiClient.post<ServerMuteStatus>('/api/chats/mute', { targetId, duration })
      );
      if (seq === this.changeSeq) {
        this.localMuteCache.set(key, res.mutedUntil ?? null);
        this.onCacheChanged();
      }
      return { ...res, isMuted: true };
    } catch (err) {
      this.revertLocal(key, seq);
      throw err;
    }
  }

  /** Optimistic, like {@link muteChat}: unmuted at once, re-muted if the server refuses. */
  async unmuteChat(targetId: string): Promise<MuteStatus> {
    const key = normalizeKey(targetId);
    const seq = await this.applyLocal(key, undefined);
    try {
      const res = toMuteStatus(await apiClient.post<ServerMuteStatus>('/api/chats/unmute', { targetId }));
      return { ...res, isMuted: false };
    } catch (err) {
      this.revertLocal(key, seq);
      throw err;
    }
  }

  /** Previous value per key, kept while an optimistic change waits for the server. */
  private pendingPrevious = new Map<string, { seq: number; had: boolean; until: string | null | undefined }>();

  /** Applies a mute (expiry or null) or an unmute (undefined) locally; returns its change number. */
  private async applyLocal(key: string, until: string | null | undefined): Promise<number> {
    await this.ready();
    this.changeSeq += 1;
    const seq = this.changeSeq;
    this.pendingPrevious.set(key, {
      seq,
      had: this.localMuteCache.has(key),
      until: this.localMuteCache.get(key),
    });
    if (until === undefined) {
      this.localMuteCache.delete(key);
    } else {
      this.localMuteCache.set(key, until);
    }
    this.onCacheChanged();
    return seq;
  }

  private revertLocal(key: string, seq: number): void {
    const previous = this.pendingPrevious.get(key);
    if (previous?.seq === seq) this.pendingPrevious.delete(key);
    // A newer mute/unmute/sync already replaced this change: leave its state alone.
    if (seq !== this.changeSeq || !previous) return;
    this.changeSeq += 1;
    if (previous.had) {
      this.localMuteCache.set(key, previous.until ?? null);
    } else {
      this.localMuteCache.delete(key);
    }
    this.onCacheChanged();
  }

  async getMuteStatus(targetId: string): Promise<MuteStatus> {
    const seq = this.changeSeq;
    try {
      const res = toMuteStatus(
        await apiClient.get<ServerMuteStatus>(`/api/chats/${encodeURIComponent(targetId)}/mute-status`)
      );
      await this.ready();
      if (seq === this.changeSeq) {
        const key = normalizeKey(targetId);
        if (res.isMuted) {
          this.localMuteCache.set(key, res.mutedUntil ?? null);
        } else {
          this.localMuteCache.delete(key);
        }
        this.onCacheChanged();
      }
      return { ...res, isMuted: this.isChatMutedLocally(targetId) };
    } catch {
      // Offline: answer from the local cache.
      await this.ready();
      return {
        targetId,
        isMuted: this.isChatMutedLocally(targetId),
        mutedUntil: this.localMuteCache.get(normalizeKey(targetId)) ?? null,
      };
    }
  }

  /** Replaces the local mute list with the server's (the source of truth for pushes). */
  async syncActiveMutes(): Promise<void> {
    const seq = this.changeSeq;
    try {
      const list = await apiClient.get<ServerMuteStatus[]>('/api/chats/mutes');
      if (!Array.isArray(list)) return;
      await this.ready();
      if (seq !== this.changeSeq) return; // a mute/unmute happened meanwhile; next sync catches up
      this.localMuteCache.clear();
      list.forEach((item) => {
        if (readIsMuted(item) && item.targetId) {
          this.localMuteCache.set(normalizeKey(item.targetId), item.mutedUntil ?? null);
        }
      });
      this.onCacheChanged();
    } catch {}
  }

  /** Forgets every local mute (logout): the next account must not inherit them. */
  async clear(): Promise<void> {
    this.changeSeq += 1;
    this.localMuteCache.clear();
    this.onCacheChanged(false);
    await storageService.deleteItem(STORAGE_MUTES_KEY).catch(() => {});
  }

  private onCacheChanged(persist = true): void {
    this.pruneExpired();
    this.scheduleExpiryCheck();
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {}
    });
    if (persist) {
      const obj: Record<string, string | null> = {};
      this.localMuteCache.forEach((until, key) => {
        obj[key] = until;
      });
      storageService.setItem(STORAGE_MUTES_KEY, JSON.stringify(obj)).catch(() => {});
    }
  }

  private pruneExpired(): void {
    const now = Date.now();
    this.localMuteCache.forEach((until, key) => {
      if (until !== null && !(parseUntil(until) > now)) this.localMuteCache.delete(key);
    });
  }

  /** Re-renders mute icons when the next timed mute ends, instead of showing it until a refresh. */
  private scheduleExpiryCheck(): void {
    if (this.expiryTimer) {
      clearTimeout(this.expiryTimer);
      this.expiryTimer = null;
    }
    let next = Infinity;
    this.localMuteCache.forEach((until) => {
      if (until !== null) next = Math.min(next, parseUntil(until));
    });
    if (!Number.isFinite(next)) return;
    const delay = Math.min(Math.max(next - Date.now(), 0) + 500, MAX_TIMER_MS);
    this.expiryTimer = setTimeout(() => {
      this.expiryTimer = null;
      this.onCacheChanged();
    }, delay);
  }
}

export const chatMuteApi = new ChatMuteApi();
