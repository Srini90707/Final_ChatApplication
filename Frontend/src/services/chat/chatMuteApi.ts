import { apiClient } from '@/services/api/apiClient';
import { storageService } from '@/services/storage/storageService';

export type MuteDuration = 'EIGHT_HOURS' | 'ONE_WEEK' | 'ALWAYS';

export interface MuteStatus {
  targetId: string;
  isMuted: boolean;
  mutedUntil?: string | null;
}

const STORAGE_MUTES_KEY = 'chat_active_mutes_map';

class ChatMuteApi {
  private localMuteCache: Map<string, string | null> = new Map();
  private isLoaded = false;
  private listeners: Set<() => void> = new Set();

  /**
   * Notified whenever the local mute state changes (mute, unmute, status refresh, sync), so lists
   * that render mute icons can update without re-rendering on every unrelated change.
   */
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    this.listeners.forEach((fn) => {
      try { fn(); } catch {}
    });
  }

  private normalize(id?: string): string {
    if (!id) return '';
    const trimmed = id.trim();
    // Normalize phone numbers (strip non-digits, get last 10 digits if applicable)
    if (/^\+?\d{7,15}$/.test(trimmed)) {
      const digits = trimmed.replace(/\D/g, '');
      return digits.length >= 10 ? digits.slice(-10) : digits;
    }
    return trimmed;
  }

  private async loadLocalCache(): Promise<void> {
    if (this.isLoaded) return;
    try {
      const raw = await storageService.getItem(STORAGE_MUTES_KEY);
      if (raw) {
        const parsed: Record<string, string | null> = JSON.parse(raw);
        const now = Date.now();
        this.localMuteCache.clear();
        Object.entries(parsed).forEach(([key, until]) => {
          if (!until || Date.parse(until) > now) {
            this.localMuteCache.set(key, until);
          }
        });
      }
      this.isLoaded = true;
    } catch {
      this.isLoaded = true;
    }
  }

  private async saveLocalCache(): Promise<void> {
    this.notifyListeners();
    try {
      const obj: Record<string, string | null> = {};
      this.localMuteCache.forEach((until, key) => {
        obj[key] = until;
      });
      await storageService.setItem(STORAGE_MUTES_KEY, JSON.stringify(obj));
    } catch {}
  }

  isChatMutedLocally(targetId?: string): boolean {
    if (!targetId) return false;
    const key = this.normalize(targetId);
    const until = this.localMuteCache.get(key);
    if (until === undefined) return false;
    if (until === null) return true; // Always
    return Date.parse(until) > Date.now();
  }

  async muteChat(
    targetId: string,
    duration: MuteDuration = 'EIGHT_HOURS',
    userId?: string
  ): Promise<MuteStatus> {
    const res = await apiClient.post<MuteStatus>('/api/chats/mute', {
      targetId,
      duration,
      userId,
    });

    await this.loadLocalCache();
    const key = this.normalize(targetId);
    this.localMuteCache.set(key, res.mutedUntil || null);
    await this.saveLocalCache();

    return res;
  }

  async unmuteChat(targetId: string, userId?: string): Promise<MuteStatus> {
    const res = await apiClient.post<MuteStatus>('/api/chats/unmute', {
      targetId,
      userId,
    });

    await this.loadLocalCache();
    const key = this.normalize(targetId);
    this.localMuteCache.delete(key);
    await this.saveLocalCache();

    return res;
  }

  async getMuteStatus(targetId: string, userId?: string): Promise<MuteStatus> {
    try {
      const res = await apiClient.get<MuteStatus>(
        `/api/chats/${encodeURIComponent(targetId)}/mute-status`,
        userId ? { params: { userId } } : undefined
      );

      await this.loadLocalCache();
      const key = this.normalize(targetId);
      if (res.isMuted) {
        this.localMuteCache.set(key, res.mutedUntil || null);
      } else {
        this.localMuteCache.delete(key);
      }
      await this.saveLocalCache();

      return res;
    } catch {
      // Fallback to local cache if network is offline
      const isMuted = this.isChatMutedLocally(targetId);
      return {
        targetId,
        isMuted,
        mutedUntil: this.localMuteCache.get(this.normalize(targetId)) || null,
      };
    }
  }

  async syncActiveMutes(userId?: string): Promise<void> {
    try {
      const list = await apiClient.get<MuteStatus[]>(
        '/api/chats/mutes',
        userId ? { params: { userId } } : undefined
      );

      this.localMuteCache.clear();
      list.forEach((item) => {
        if (item.isMuted) {
          this.localMuteCache.set(this.normalize(item.targetId), item.mutedUntil || null);
        }
      });
      this.isLoaded = true;
      await this.saveLocalCache();
    } catch {}
  }
}

export const chatMuteApi = new ChatMuteApi();

