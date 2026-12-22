import nacl from 'tweetnacl';
import { decodeBase64, decodeUTF8, encodeBase64, encodeUTF8 } from 'tweetnacl-util';
import { API_CONFIG, GROUP_ENDPOINTS } from '@/config/api';
import { apiClient } from '@/services/api/apiClient';
import { ApiError } from '@/services/api/apiError';
import { cryptoService } from '@/services/crypto/cryptoService';
import { storageService } from '@/services/storage/storageService';

/**
 * End-to-end encryption for group chats.
 *
 * Each group has a random 256-bit key per "epoch". A member's device creates it and uploads only
 * copies sealed to every member's X25519 public key (nacl.box from a one-time ephemeral key), so
 * the server stores nothing it can read. When the member list changes, or a member's device key
 * changes, the server flags the group and the next sender (or the next member to open the chat)
 * creates a new epoch for the current members only:
 * - a removed member cannot read anything sent after their removal;
 * - a new member cannot read anything sent before they joined;
 * - the server refuses group messages not encrypted with the current key (409 GROUP_KEY_STALE),
 *   and the app then refreshes the key and re-sends transparently.
 *
 * Message format: ENC:g2:{"e":<epoch>,"n":<24-byte nonce b64>,"c":<XSalsa20-Poly1305 b64>}.
 * The old ENC:grp: format (key derived from the group id, readable by anyone who knows the id)
 * remains readable for history but is never written again.
 */

export const GROUP_CIPHER_PREFIX = 'ENC:g2:';
const LEGACY_GROUP_PREFIX = 'ENC:grp:';
export const GROUP_UNREADABLE_TEXT = '[Encrypted Group Message]';

/** After this long the cached group state is re-checked before the next send. */
const STATE_TTL_MS = 10 * 60 * 1000;
/** An unknown epoch triggers at most one key fetch per group in this window. */
const MISSING_KEY_REFETCH_MS = 15 * 1000;
/** Sealed keys kept on the device per group (newest first); older ones are re-fetched on demand. */
const MAX_PERSISTED_EPOCHS = 32;
const MAX_ROTATE_ATTEMPTS = 3;
const MAX_SEND_ATTEMPTS = 3;
const MAX_DECRYPT_CACHE = 3000;

interface MemberKey {
  number: string;
  publicKey: string | null;
}

interface KeyBundle {
  currentEpoch: number;
  rotationNeeded: boolean;
  envelopes: { epoch: number; wrappedKey: string; nonce: string; wrappedBy: string }[];
  members: MemberKey[];
}

interface GroupState {
  currentEpoch: number;
  rotationNeeded: boolean;
  members: MemberKey[];
  fetchedAt: number;
}

const last10 = (value?: string | null): string => (value || '').replace(/\D/g, '').slice(-10);

const storageKeyFor = (owner: string, groupId: string): string =>
  `chat_gk_v1_${owner}_${groupId.replace(/[^A-Za-z0-9._-]/g, '_')}`;

/** True when the server rejected a group message or key upload because the key moved on. */
export function isGroupKeyConflict(err: unknown): boolean {
  return ApiError.isApiError(err) && err.statusCode === 409;
}

class GroupCrypto {
  /** Digits of the signed-in user the cached keys belong to: everything resets on account switch. */
  private owner: string | null = null;
  private keys = new Map<string, Map<number, Uint8Array>>();
  private states = new Map<string, GroupState>();
  private persistedLoaded = new Map<string, Promise<void>>();
  private bundleRequests = new Map<string, Promise<GroupState>>();
  private rotations = new Map<string, Promise<void>>();
  private lastMissingFetch = new Map<string, number>();
  private decryptCache = new Map<string, string>();

  private async currentOwner(): Promise<string> {
    const session = await storageService.getAuthSession();
    const owner = last10(session?.user?.mobileNumber || session?.user?.id);
    if (owner !== this.owner) {
      this.owner = owner;
      this.keys.clear();
      this.states.clear();
      this.persistedLoaded.clear();
      this.bundleRequests.clear();
      this.rotations.clear();
      this.lastMissingFetch.clear();
      this.decryptCache.clear();
    }
    return owner;
  }

  private keyMap(groupId: string): Map<number, Uint8Array> {
    let map = this.keys.get(groupId);
    if (!map) {
      map = new Map();
      this.keys.set(groupId, map);
    }
    return map;
  }

  /** Loads the group keys saved on this device (once per group per process). */
  private loadPersisted(owner: string, groupId: string): Promise<void> {
    let pending = this.persistedLoaded.get(groupId);
    if (!pending) {
      pending = (async () => {
        if (!owner) return;
        try {
          const raw = await storageService.getItem(storageKeyFor(owner, groupId));
          if (!raw || this.owner !== owner) return;
          const saved = JSON.parse(raw) as Record<string, string>;
          const map = this.keyMap(groupId);
          for (const [epoch, keyB64] of Object.entries(saved)) {
            const key = decodeBase64(keyB64);
            if (key.length === nacl.secretbox.keyLength && !map.has(Number(epoch))) {
              map.set(Number(epoch), key);
            }
          }
        } catch {
          // Corrupt entry: the keys are fetched from the server again.
        }
      })();
      this.persistedLoaded.set(groupId, pending);
    }
    return pending;
  }

  private async persist(owner: string, groupId: string): Promise<void> {
    if (!owner || this.owner !== owner) return;
    const map = this.keys.get(groupId);
    if (!map || map.size === 0) return;
    const newest = [...map.entries()].sort((a, b) => b[0] - a[0]).slice(0, MAX_PERSISTED_EPOCHS);
    const value: Record<string, string> = {};
    for (const [epoch, key] of newest) value[String(epoch)] = encodeBase64(key);
    try {
      await storageService.setItem(storageKeyFor(owner, groupId), JSON.stringify(value));
    } catch {
      // Not fatal: keys are re-fetched from the server next time.
    }
  }

  /** Opens a group key sealed to this device (current or a retired device key). */
  private unwrap(wrappedKey: string, nonce: string, privateKeys: Uint8Array[]): Uint8Array | null {
    try {
      const packed = decodeBase64(wrappedKey);
      const nonceBytes = decodeBase64(nonce);
      if (packed.length <= nacl.box.publicKeyLength || nonceBytes.length !== nacl.box.nonceLength) return null;
      const ephemeralPub = packed.subarray(0, nacl.box.publicKeyLength);
      const box = packed.subarray(nacl.box.publicKeyLength);
      for (const priv of privateKeys) {
        const key = nacl.box.open(box, nonceBytes, ephemeralPub, priv);
        if (key && key.length === nacl.secretbox.keyLength) return key;
      }
    } catch {}
    return null;
  }

  private async applyBundle(owner: string, groupId: string, bundle: KeyBundle): Promise<GroupState> {
    const map = this.keyMap(groupId);
    const unknown = (bundle.envelopes || []).filter((e) => !map.has(e.epoch));
    if (unknown.length > 0) {
      const privateKeys = (await cryptoService.getMyPrivateKeys()).map((k) => decodeBase64(k));
      let added = false;
      for (const envelope of unknown) {
        const key = this.unwrap(envelope.wrappedKey, envelope.nonce, privateKeys);
        if (key) {
          map.set(envelope.epoch, key);
          added = true;
        }
      }
      if (added) void this.persist(owner, groupId);
    }
    const state: GroupState = {
      currentEpoch: Number(bundle.currentEpoch) || 0,
      rotationNeeded: !!bundle.rotationNeeded,
      members: Array.isArray(bundle.members) ? bundle.members : [],
      fetchedAt: Date.now(),
    };
    if (this.owner === owner) this.states.set(groupId, state);
    return state;
  }

  /** Fetches this member's sealed keys and the group's key state (one request per group at a time). */
  private fetchBundle(owner: string, groupId: string): Promise<GroupState> {
    let pending = this.bundleRequests.get(groupId);
    if (!pending) {
      pending = (async () => {
        try {
          const bundle = await apiClient.get<KeyBundle>(GROUP_ENDPOINTS.KEYS(groupId));
          return await this.applyBundle(owner, groupId, bundle);
        } finally {
          this.bundleRequests.delete(groupId);
        }
      })();
      this.bundleRequests.set(groupId, pending);
    }
    return pending;
  }

  private async freshState(owner: string, groupId: string): Promise<GroupState> {
    await this.loadPersisted(owner, groupId);
    const cached = this.states.get(groupId);
    if (cached && Date.now() - cached.fetchedAt < STATE_TTL_MS) return cached;
    return this.fetchBundle(owner, groupId);
  }

  /**
   * Creates the next key epoch, sealed to every current member that has a device key. Only one
   * rotation per group runs at a time; when another member wins the race, their key is used.
   */
  private rotate(owner: string, groupId: string): Promise<void> {
    let pending = this.rotations.get(groupId);
    if (!pending) {
      pending = (async () => {
        try {
          for (let attempt = 0; attempt < MAX_ROTATE_ATTEMPTS; attempt++) {
            const state = await this.fetchBundle(owner, groupId);
            if (!state.rotationNeeded && this.keyMap(groupId).has(state.currentEpoch)) return;

            const myPublicKey = await cryptoService.getMyPublicKey();
            const recipients = new Map<string, string>();
            for (const member of state.members) {
              const number = last10(member.number);
              if (number && member.publicKey) recipients.set(number, member.publicKey);
            }
            // Always seal my own copy with the key this device actually holds.
            recipients.set(owner, myPublicKey);

            const groupKey = nacl.randomBytes(nacl.secretbox.keyLength);
            const ephemeral = nacl.box.keyPair();
            const envelopes = [...recipients.entries()].map(([member, publicKey]) => {
              const nonce = nacl.randomBytes(nacl.box.nonceLength);
              const box = nacl.box(groupKey, nonce, decodeBase64(publicKey), ephemeral.secretKey);
              const packed = new Uint8Array(ephemeral.publicKey.length + box.length);
              packed.set(ephemeral.publicKey, 0);
              packed.set(box, ephemeral.publicKey.length);
              return { member, wrappedKey: encodeBase64(packed), nonce: encodeBase64(nonce) };
            });
            ephemeral.secretKey.fill(0);

            const nextEpoch = state.currentEpoch + 1;
            try {
              const bundle = await apiClient.post<KeyBundle>(GROUP_ENDPOINTS.KEYS(groupId), {
                epoch: nextEpoch,
                envelopes,
              });
              this.keyMap(groupId).set(nextEpoch, groupKey);
              void this.persist(owner, groupId);
              await this.applyBundle(owner, groupId, bundle);
              return;
            } catch (err) {
              // Someone else rotated first, or the member list changed meanwhile: re-read and retry.
              if (!isGroupKeyConflict(err)) throw err;
            }
          }
          throw new Error('Could not agree on a group key, please try again.');
        } finally {
          this.rotations.delete(groupId);
        }
      })();
      this.rotations.set(groupId, pending);
    }
    return pending;
  }

  /** The key to send with, creating a new epoch first when the group needs one. */
  private async sendingKey(owner: string, groupId: string): Promise<{ epoch: number; key: Uint8Array }> {
    let state = await this.freshState(owner, groupId);
    let key = this.keyMap(groupId).get(state.currentEpoch);
    if (state.rotationNeeded || !key) {
      await this.rotate(owner, groupId);
      state = this.states.get(groupId) || state;
      key = this.keyMap(groupId).get(state.currentEpoch);
    }
    if (!key || state.rotationNeeded) {
      throw new Error('Group encryption key unavailable.');
    }
    return { epoch: state.currentEpoch, key };
  }

  /** Encrypts with the group's current key. Throws rather than ever returning plaintext. */
  async encrypt(text: string, groupId: string): Promise<string> {
    if (!text) return text;
    if (API_CONFIG.MOCK_AUTH) return cryptoService.encryptGroupMessage(text, groupId);
    const owner = await this.currentOwner();
    const { epoch, key } = await this.sendingKey(owner, groupId);
    const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
    const cipher = nacl.secretbox(decodeUTF8(text), nonce, key);
    const wire = `${GROUP_CIPHER_PREFIX}${JSON.stringify({ e: epoch, n: encodeBase64(nonce), c: encodeBase64(cipher) })}`;
    this.rememberPlaintext(groupId, wire, text);
    return wire;
  }

  /**
   * Encrypts and sends; when the server answers that the key moved on (membership changed,
   * another member rotated), refreshes the key and sends again with the new one.
   */
  async sendEncrypted<T>(groupId: string, plaintext: string, send: (cipherText: string) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      const cipherText = plaintext ? await this.encrypt(plaintext, groupId) : plaintext;
      try {
        return await send(cipherText);
      } catch (err) {
        if (!isGroupKeyConflict(err) || attempt >= MAX_SEND_ATTEMPTS) throw err;
        this.invalidate(groupId);
      }
    }
  }

  /** Forces the next encrypt to re-read the group's key state from the server. */
  invalidate(groupId: string): void {
    const state = this.states.get(groupId);
    if (state) state.fetchedAt = 0;
  }

  /**
   * Loads keys when a group chat opens, and creates a new key if the group needs one, so the
   * first message does not wait for it.
   */
  async prepare(groupId: string): Promise<void> {
    if (!groupId || API_CONFIG.MOCK_AUTH) return;
    try {
      const owner = await this.currentOwner();
      await this.loadPersisted(owner, groupId);
      const state = await this.fetchBundle(owner, groupId);
      if (state.rotationNeeded || !this.keyMap(groupId).has(state.currentEpoch)) {
        await this.rotate(owner, groupId);
      }
    } catch {
      // Sending retries this on demand.
    }
  }

  private rememberPlaintext(groupId: string, wire: string, plaintext: string): void {
    const cacheKey = `${groupId}|${wire}`;
    if (this.decryptCache.size >= MAX_DECRYPT_CACHE) {
      const oldest = this.decryptCache.keys().next().value;
      if (oldest !== undefined) this.decryptCache.delete(oldest);
    }
    this.decryptCache.set(cacheKey, plaintext);
  }

  private parse(raw: string): { e: number; n: string; c: string } | null {
    try {
      const parsed = JSON.parse(raw.slice(GROUP_CIPHER_PREFIX.length));
      if (typeof parsed?.e === 'number' && typeof parsed?.n === 'string' && typeof parsed?.c === 'string') {
        return parsed;
      }
    } catch {}
    return null;
  }

  private open(parsed: { n: string; c: string }, key: Uint8Array): string | null {
    try {
      const opened = nacl.secretbox.open(decodeBase64(parsed.c), decodeBase64(parsed.n), key);
      return opened ? encodeUTF8(opened) : null;
    } catch {
      return null;
    }
  }

  /**
   * Decrypts a group message. Unknown text formats are returned unchanged; a message whose key
   * this member never received (sent before they joined) reads as GROUP_UNREADABLE_TEXT.
   */
  async decrypt(raw: string, groupId: string): Promise<string> {
    if (!raw) return raw;
    if (raw.startsWith(LEGACY_GROUP_PREFIX)) return cryptoService.decryptGroupMessage(raw, groupId);
    if (!raw.startsWith(GROUP_CIPHER_PREFIX)) return raw;

    const cacheKey = `${groupId}|${raw}`;
    const owner = await this.currentOwner();
    const cached = this.decryptCache.get(cacheKey);
    if (cached !== undefined) return cached;

    const parsed = this.parse(raw);
    if (!parsed) return GROUP_UNREADABLE_TEXT;

    await this.loadPersisted(owner, groupId);
    let key = this.keyMap(groupId).get(parsed.e);
    if (!key) {
      const last = this.lastMissingFetch.get(groupId) || 0;
      const state = this.states.get(groupId);
      // A newer epoch than we know is always worth one fetch; otherwise rate-limit the lookups.
      const newer = !state || parsed.e > state.currentEpoch;
      if (newer || Date.now() - last > MISSING_KEY_REFETCH_MS) {
        this.lastMissingFetch.set(groupId, Date.now());
        try {
          await this.fetchBundle(owner, groupId);
        } catch {}
        key = this.keyMap(groupId).get(parsed.e);
      }
    }
    if (!key) return GROUP_UNREADABLE_TEXT;

    const plaintext = this.open(parsed, key);
    if (plaintext === null) return GROUP_UNREADABLE_TEXT;
    this.rememberPlaintext(groupId, raw, plaintext);
    return plaintext;
  }
}

export const groupCrypto = new GroupCrypto();
