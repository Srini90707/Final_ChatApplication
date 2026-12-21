import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import nacl from 'tweetnacl';
import { decodeBase64, decodeUTF8, encodeBase64, encodeUTF8 } from 'tweetnacl-util';
import { storageService } from './storageService';

/**
 * Local-first cache for large, frequently rewritten UI data (conversation list, recent messages).
 *
 * Why not SecureStore: SecureStore is a keystore for small secrets (~2 KB per value). Message and
 * conversation caches exceed that, so writes failed silently and the "instant open" cache never
 * survived an app restart; every read/write also paid keystore latency.
 *
 * Design:
 * - Memory first: `peek()` is synchronous, so screens can render cached data on their first frame.
 * - Persisted to app cache files, encrypted at rest with XSalsa20-Poly1305 (nacl.secretbox). Only
 *   the 32-byte key lives in SecureStore. Cached messages are decrypted plaintext, so they must
 *   not be written to disk unencrypted.
 * - Writes are debounced per key, so bursts of state updates cost one disk write.
 * - Every failure degrades to memory-only; the cache never breaks the app.
 */

const CACHE_DIR_NAME = 'chat-cache-v1';
const ENCRYPTION_KEY_STORAGE = 'chat_cache_encryption_key_v1';
const WRITE_DEBOUNCE_MS = 400;

const isWeb = Platform.OS === 'web';

function fileNameForKey(key: string): string {
  // Reversible, filesystem-safe encoding (avoids collisions such as "+91x" vs "_91x").
  return `${key.replace(/[^a-zA-Z0-9_-]/g, (c) => `.${c.charCodeAt(0).toString(16)}.`)}.bin`;
}

class CacheStore {
  private memory = new Map<string, unknown>();
  private pendingWrites = new Map<string, ReturnType<typeof setTimeout>>();
  private inFlightLoads = new Map<string, Promise<unknown>>();
  private keyPromise: Promise<Uint8Array | null> | null = null;
  private directory: Directory | null = null;
  /** Bumped by clearAll() so reads/writes started before a logout are discarded. */
  private generation = 0;

  /** Synchronous, memory-only lookup. Returns undefined when not loaded yet. */
  peek<T>(key: string): T | undefined {
    return this.memory.get(key) as T | undefined;
  }

  /** Memory first, then disk. Concurrent calls for the same key share one disk read. */
  async get<T>(key: string): Promise<T | undefined> {
    if (this.memory.has(key)) {
      return this.memory.get(key) as T;
    }
    const existing = this.inFlightLoads.get(key);
    if (existing) {
      return (await existing) as T | undefined;
    }

    const generation = this.generation;
    const load = this.readPersisted<T>(key)
      .then((value) => {
        // Do not clobber a newer in-memory value, and drop results from before a clearAll().
        if (value !== undefined && generation === this.generation && !this.memory.has(key)) {
          this.memory.set(key, value);
        }
        return this.memory.get(key) as T | undefined;
      })
      .finally(() => {
        this.inFlightLoads.delete(key);
      });

    this.inFlightLoads.set(key, load);
    return load;
  }

  /** Updates memory immediately and persists in the background (debounced). */
  set<T>(key: string, value: T): void {
    this.memory.set(key, value);
    this.schedulePersist(key);
  }

  /** Removes every cached entry from memory and disk (used on logout). */
  async clearAll(): Promise<void> {
    this.generation += 1;
    this.pendingWrites.forEach((timer) => clearTimeout(timer));
    this.pendingWrites.clear();
    this.memory.clear();
    this.inFlightLoads.clear();

    if (isWeb) {
      return;
    }
    try {
      const dir = this.getDirectory();
      if (dir?.exists) {
        dir.delete();
      }
      this.directory = null;
    } catch {
      // Nothing to clean up
    }
  }

  // ---------------------------------------------------------------------------

  private schedulePersist(key: string): void {
    const existing = this.pendingWrites.get(key);
    if (existing) {
      clearTimeout(existing);
    }
    const generation = this.generation;
    const timer = setTimeout(() => {
      this.pendingWrites.delete(key);
      if (generation !== this.generation || !this.memory.has(key)) return;
      this.writePersisted(key, this.memory.get(key)).catch(() => {});
    }, WRITE_DEBOUNCE_MS);
    this.pendingWrites.set(key, timer);
  }

  private getDirectory(): Directory | null {
    if (isWeb) return null;
    if (this.directory) return this.directory;
    try {
      const dir = new Directory(Paths.cache, CACHE_DIR_NAME);
      if (!dir.exists) {
        dir.create({ intermediates: true, idempotent: true });
      }
      this.directory = dir;
      return dir;
    } catch {
      return null;
    }
  }

  private getEncryptionKey(): Promise<Uint8Array | null> {
    if (!this.keyPromise) {
      this.keyPromise = (async () => {
        try {
          const stored = await storageService.getItem(ENCRYPTION_KEY_STORAGE);
          if (stored) {
            const bytes = decodeBase64(stored);
            if (bytes.length === nacl.secretbox.keyLength) return bytes;
          }
          const fresh = nacl.randomBytes(nacl.secretbox.keyLength);
          await storageService.setItem(ENCRYPTION_KEY_STORAGE, encodeBase64(fresh));
          return fresh;
        } catch {
          return null;
        }
      })();
    }
    return this.keyPromise;
  }

  private async readPersisted<T>(key: string): Promise<T | undefined> {
    try {
      if (isWeb) {
        const raw = await storageService.getItem(key);
        return raw ? (JSON.parse(raw) as T) : undefined;
      }

      const dir = this.getDirectory();
      if (!dir) return undefined;
      const file = new File(dir, fileNameForKey(key));
      if (!file.exists) return undefined;

      const encryptionKey = await this.getEncryptionKey();
      if (!encryptionKey) return undefined;

      const payload = await file.bytes();
      if (payload.length <= nacl.secretbox.nonceLength) return undefined;
      const nonce = payload.subarray(0, nacl.secretbox.nonceLength);
      const box = payload.subarray(nacl.secretbox.nonceLength);
      const opened = nacl.secretbox.open(box, nonce, encryptionKey);
      if (!opened) {
        // Corrupt or written with an old key: discard
        try { file.delete(); } catch {}
        return undefined;
      }
      return JSON.parse(encodeUTF8(opened)) as T;
    } catch {
      return undefined;
    }
  }

  private async writePersisted(key: string, value: unknown): Promise<void> {
    try {
      const json = JSON.stringify(value);
      if (isWeb) {
        await storageService.setItem(key, json);
        return;
      }

      const dir = this.getDirectory();
      const encryptionKey = await this.getEncryptionKey();
      if (!dir || !encryptionKey) return;

      const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
      const box = nacl.secretbox(decodeUTF8(json), nonce, encryptionKey);
      const payload = new Uint8Array(nonce.length + box.length);
      payload.set(nonce, 0);
      payload.set(box, nonce.length);

      const file = new File(dir, fileNameForKey(key));
      if (!file.exists) {
        file.create({ intermediates: true });
      }
      await file.write(payload);
    } catch {
      // Memory copy remains authoritative for this session
    }
  }
}

export const cacheStore = new CacheStore();

/** Cache keys shared by the chat list and chat screens. */
export const CACHE_KEYS = {
  conversations: 'chat_conversations_cache_v2',
  messages: (chatUserId: string) => `chat_messages_cache_v2_${chatUserId}`,
  groupDetails: (groupId: string) => `chat_group_details_cache_v1_${groupId}`,
};
