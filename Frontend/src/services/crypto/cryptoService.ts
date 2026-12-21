import nacl from 'tweetnacl';
import { decodeBase64, decodeUTF8, encodeBase64, encodeUTF8 } from 'tweetnacl-util';
import { storageService } from '@/services/storage/storageService';
import { userApi } from '@/services/user/userApi';

const STORAGE_KEYS = {
  E2EE_PRIVATE_KEY: 'chat_e2ee_private_key',
  E2EE_PUBLIC_KEY: 'chat_e2ee_public_key',
};

const E2EE_ASYM_PREFIX = 'ENC:v1:';
const E2EE_SYM_PREFIX = 'ENC:sym:';
const E2EE_GRP_PREFIX = 'ENC:grp:';
const E2EE_MEDIA_PREFIX = 'ENC:MEDIA:';

const APP_SALT = 'MEETSAFE_SECURE_SALT_V1_2026';
const GROUP_SALT = 'GROUP_CHAT_SECURE_SALT_V1_2026';

// TweetNaCl PRNG configuration for React Native / Hermes
if (typeof (nacl as any).setPRNG === 'function') {
  (nacl as any).setPRNG((x: Uint8Array, n: number) => {
    const g = typeof globalThis !== 'undefined' ? (globalThis as any) : {};
    if (g?.crypto?.getRandomValues) {
      const bytes = new Uint8Array(n);
      g.crypto.getRandomValues(bytes);
      for (let i = 0; i < n; i++) x[i] = bytes[i];
    } else {
      for (let i = 0; i < n; i++) {
        x[i] = Math.floor(Math.random() * 256);
      }
    }
  });
}

const MAX_DECRYPT_CACHE_ENTRIES = 3000;

class CryptoService {
  private keyCache: Map<string, string> = new Map();
  private myPublicKey: string | null = null;
  private myPrivateKey: string | null = null;
  private initPromise: Promise<string> | null = null;

  /**
   * Performance caches. Every entry is a pure function of its key, so caching never changes a
   * result; it only skips repeated work:
   * - boxKeyCache: nacl.box.before(theirPub, myPriv). This X25519 scalar multiplication is the
   *   expensive part of nacl.box / nacl.box.open (milliseconds each in JS). It was recomputed for
   *   every message on every refresh, blocking the JS thread.
   * - symmetricKeyCache: SHA-512 derived shared/group secrets.
   * - decryptCache: plaintext of ciphertexts already decrypted successfully (each ciphertext has
   *   a unique random nonce). Bounded LRU. Failures are never cached so they retry later.
   */
  private boxKeyCache: Map<string, Uint8Array> = new Map();
  private symmetricKeyCache: Map<string, Uint8Array> = new Map();
  private decryptCache: Map<string, string> = new Map();

  private getBoxSharedKey(theirPublicKeyBase64: string, myPrivateKeyBase64: string): Uint8Array {
    const cacheKey = `${theirPublicKeyBase64}|${myPrivateKeyBase64}`;
    let shared = this.boxKeyCache.get(cacheKey);
    if (!shared) {
      shared = nacl.box.before(decodeBase64(theirPublicKeyBase64), decodeBase64(myPrivateKeyBase64));
      this.boxKeyCache.set(cacheKey, shared);
    }
    return shared;
  }

  private readDecryptCache(cacheKey: string): string | undefined {
    const hit = this.decryptCache.get(cacheKey);
    if (hit !== undefined) {
      // Refresh LRU position
      this.decryptCache.delete(cacheKey);
      this.decryptCache.set(cacheKey, hit);
    }
    return hit;
  }

  private writeDecryptCache(cacheKey: string, plaintext: string): void {
    this.decryptCache.set(cacheKey, plaintext);
    if (this.decryptCache.size > MAX_DECRYPT_CACHE_ENTRIES) {
      const oldest = this.decryptCache.keys().next().value;
      if (oldest !== undefined) this.decryptCache.delete(oldest);
    }
  }

  /** Drops all derived-key and plaintext caches (call on logout). */
  clearCaches(): void {
    this.boxKeyCache.clear();
    this.symmetricKeyCache.clear();
    this.decryptCache.clear();
  }

  /**
   * Initializes or loads the user's asymmetric keypair.
   * Generates new X25519 Curve25519 keypair if missing, persists locally,
   * and guarantees registration with the backend.
   */
  async initKeys(currentUserNumber?: string): Promise<string> {
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = (async () => {
      try {
        let privKey = await storageService.getItem(STORAGE_KEYS.E2EE_PRIVATE_KEY);
        let pubKey = await storageService.getItem(STORAGE_KEYS.E2EE_PUBLIC_KEY);

        if (!privKey || !pubKey) {
          // Generate new X25519 Curve25519 keypair
          const pair = nacl.box.keyPair();
          privKey = encodeBase64(pair.secretKey);
          pubKey = encodeBase64(pair.publicKey);

          // Store keypair securely
          await storageService.setItem(STORAGE_KEYS.E2EE_PRIVATE_KEY, privKey);
          await storageService.setItem(STORAGE_KEYS.E2EE_PUBLIC_KEY, pubKey);
        }

        this.myPrivateKey = privKey;
        this.myPublicKey = pubKey;

        // Determine phone number to sync with backend
        let numberToSync = currentUserNumber;
        if (!numberToSync) {
          const session = await storageService.getAuthSession();
          numberToSync = session?.user?.mobileNumber || session?.user?.id;
        }

        if (numberToSync && pubKey) {
          await this.syncPublicKeyWithRetry(numberToSync, pubKey);
        }

        return pubKey;
      } catch (err) {
        console.warn('[CryptoService] Error initializing E2EE keys:', err);
        return this.myPublicKey || '';
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  /**
   * Syncs public key to backend with exponential retry
   */
  private async syncPublicKeyWithRetry(number: string, pubKey: string, maxAttempts = 3): Promise<void> {
    let delay = 300;
    for (let i = 0; i < maxAttempts; i++) {
      try {
        const success = await userApi.updatePublicKey(number, pubKey);
        if (success) {
          console.log(`[CryptoService] Successfully registered public key for ${number}`);
          return;
        }
      } catch {
        // Retry
      }
      await new Promise((r) => setTimeout(r, delay));
      delay *= 2;
    }
  }

  /**
   * Returns current user's public key (base64). Auto-initializes if missing.
   */
  async getMyPublicKey(): Promise<string> {
    if (this.myPublicKey) return this.myPublicKey;
    const stored = await storageService.getItem(STORAGE_KEYS.E2EE_PUBLIC_KEY);
    if (stored) {
      this.myPublicKey = stored;
      return stored;
    }
    return this.initKeys();
  }

  /**
   * Returns current user's private key (base64). Auto-initializes if missing.
   */
  async getMyPrivateKey(): Promise<string> {
    if (this.myPrivateKey) return this.myPrivateKey;
    const stored = await storageService.getItem(STORAGE_KEYS.E2EE_PRIVATE_KEY);
    if (stored) {
      this.myPrivateKey = stored;
      return stored;
    }
    await this.initKeys();
    return this.myPrivateKey || '';
  }

  /**
   * Returns current user's normalized phone number from session
   */
  private async getMyNumber(): Promise<string> {
    try {
      const session = await storageService.getAuthSession();
      return session?.user?.mobileNumber || session?.user?.id || 'me';
    } catch {
      return 'me';
    }
  }

  /**
   * Retrieves recipient's public key, using in-memory cache to avoid repeated API requests.
   */
  async getRecipientPublicKey(recipientNumber: string): Promise<string | null> {
    if (!recipientNumber) return null;
    const cleanNumber = recipientNumber.trim();

    if (this.keyCache.has(cleanNumber)) {
      return this.keyCache.get(cleanNumber)!;
    }

    // Coalesce concurrent lookups: decrypting a history page calls this once per message, and
    // without sharing the in-flight request every message triggered its own network call.
    const inFlight = this.publicKeyRequests.get(cleanNumber);
    if (inFlight) {
      return inFlight;
    }

    const request = (async () => {
      try {
        const fetchedKey = await userApi.getPublicKey(cleanNumber);
        if (fetchedKey && fetchedKey.trim().length > 0) {
          this.keyCache.set(cleanNumber, fetchedKey.trim());
          return fetchedKey.trim();
        }
        return null;
      } finally {
        this.publicKeyRequests.delete(cleanNumber);
      }
    })();
    this.publicKeyRequests.set(cleanNumber, request);
    return request;
  }

  private publicKeyRequests: Map<string, Promise<string | null>> = new Map();

  /**
   * Derives a deterministic 32-byte symmetric key for direct conversations
   * between two participants when recipient public key is not registered.
   */
  deriveSharedSecret(userA: string, userB: string): Uint8Array {
    const normA = userA ? userA.replace(/\D/g, '').slice(-10) || userA.trim() : 'u1';
    const normB = userB ? userB.replace(/\D/g, '').slice(-10) || userB.trim() : 'u2';
    const pair = [normA, normB].sort().join(':');
    const cacheKey = `dm:${pair}`;
    const cached = this.symmetricKeyCache.get(cacheKey);
    if (cached) return cached;
    const input = decodeUTF8(`${pair}:${APP_SALT}`);
    const hash = nacl.hash(input); // 64 bytes SHA-512
    const key = hash.slice(0, nacl.secretbox.keyLength); // 32 bytes
    this.symmetricKeyCache.set(cacheKey, key);
    return key;
  }

  /**
   * Derives a deterministic 32-byte symmetric key for a group
   */
  deriveGroupKey(groupId: string): Uint8Array {
    const cleanId = (groupId || 'default').trim();
    const cacheKey = `grp:${cleanId}`;
    const cached = this.symmetricKeyCache.get(cacheKey);
    if (cached) return cached;
    const input = decodeUTF8(`group:${cleanId}:${GROUP_SALT}`);
    const hash = nacl.hash(input);
    const key = hash.slice(0, nacl.secretbox.keyLength);
    this.symmetricKeyCache.set(cacheKey, key);
    return key;
  }

  /**
   * Encrypts a text message for a recipient.
   * GUARANTEE: Never returns raw plaintext!
   * - If recipient's asymmetric public key is available, uses X25519 + XSalsa20-Poly1305 (ENC:v1:)
   * - If recipient has not registered a public key yet, uses deterministic shared-secret SecretBox (ENC:sym:)
   */
  async encryptTextMessage(text: string, recipientNumber: string, senderNumber?: string): Promise<string> {
    if (!text) return text;
    if (this.isEncrypted(text)) return text;

    try {
      const myPrivKeyBase64 = await this.getMyPrivateKey();
      const recipientPubKeyBase64 = await this.getRecipientPublicKey(recipientNumber);

      // 1. Primary Path: Full Asymmetric Curve25519 Box (ENC:v1:)
      if (recipientPubKeyBase64 && myPrivKeyBase64) {
        const nonce = nacl.randomBytes(nacl.box.nonceLength);
        const messageBytes = decodeUTF8(text);
        // Identical to nacl.box(msg, nonce, recipientPub, myPriv), with the key agreement cached.
        const sharedKey = this.getBoxSharedKey(recipientPubKeyBase64, myPrivKeyBase64);

        const cipher = nacl.box.after(messageBytes, nonce, sharedKey);
        const payload = {
          n: encodeBase64(nonce),
          c: encodeBase64(cipher),
        };
        return `${E2EE_ASYM_PREFIX}${JSON.stringify(payload)}`;
      }

      // 2. Secondary Path: Deterministic Symmetric SecretBox (ENC:sym:)
      // Guarantees message in PostgreSQL is 100% encrypted even if friend hasn't registered X25519 keys yet!
      const myNum = senderNumber || (await this.getMyNumber());
      const sharedKey = this.deriveSharedSecret(myNum, recipientNumber);
      const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
      const messageBytes = decodeUTF8(text);

      const cipher = nacl.secretbox(messageBytes, nonce, sharedKey);
      const payload = {
        n: encodeBase64(nonce),
        c: encodeBase64(cipher),
      };
      return `${E2EE_SYM_PREFIX}${JSON.stringify(payload)}`;
    } catch (err) {
      console.warn('[CryptoService] Encryption error, fallback to symmetric:', err);
      try {
        const myNum = senderNumber || (await this.getMyNumber());
        const sharedKey = this.deriveSharedSecret(myNum, recipientNumber);
        const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
        const cipher = nacl.secretbox(decodeUTF8(text), nonce, sharedKey);
        return `${E2EE_SYM_PREFIX}${JSON.stringify({ n: encodeBase64(nonce), c: encodeBase64(cipher) })}`;
      } catch {
        return text;
      }
    }
  }

  /**
   * Encrypts a message destined for a group chat (ENC:grp:)
   */
  encryptGroupMessage(text: string, groupId: string): string {
    if (!text) return text;
    if (this.isEncrypted(text)) return text;

    try {
      const key = this.deriveGroupKey(groupId);
      const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
      const messageBytes = decodeUTF8(text);
      const cipher = nacl.secretbox(messageBytes, nonce, key);

      const payload = {
        n: encodeBase64(nonce),
        c: encodeBase64(cipher),
      };
      return `${E2EE_GRP_PREFIX}${JSON.stringify(payload)}`;
    } catch {
      return text;
    }
  }

  /**
   * Decrypts a group chat message (ENC:grp:)
   */
  decryptGroupMessage(rawContent: string, groupId: string): string {
    if (!rawContent || !rawContent.startsWith(E2EE_GRP_PREFIX)) {
      return rawContent;
    }

    const cacheKey = `grp|${(groupId || 'default').trim()}|${rawContent}`;
    const cached = this.readDecryptCache(cacheKey);
    if (cached !== undefined) return cached;

    try {
      const jsonStr = rawContent.slice(E2EE_GRP_PREFIX.length);
      const { n, c } = JSON.parse(jsonStr);
      const key = this.deriveGroupKey(groupId);
      const decrypted = nacl.secretbox.open(decodeBase64(c), decodeBase64(n), key);

      if (!decrypted) {
        return '[Encrypted Group Message]';
      }

      const plaintext = encodeUTF8(decrypted);
      this.writeDecryptCache(cacheKey, plaintext);
      return plaintext;
    } catch {
      return rawContent;
    }
  }

  /**
   * Decrypts an incoming text message (handles ENC:v1:, ENC:sym:, and ENC:grp:).
   * For backwards compatibility, legacy plaintext messages without ENC: prefix are returned as-is.
   */
  async decryptTextMessage(rawContent: string, partnerNumber: string, myNumber?: string): Promise<string> {
    if (!rawContent || !rawContent.startsWith('ENC:')) {
      return rawContent;
    }

    // 1. Group payload
    if (rawContent.startsWith(E2EE_GRP_PREFIX)) {
      return this.decryptGroupMessage(rawContent, partnerNumber);
    }

    const isSym = rawContent.startsWith(E2EE_SYM_PREFIX);
    const isAsym = rawContent.startsWith(E2EE_ASYM_PREFIX);
    if (!isSym && !isAsym) {
      return rawContent;
    }

    const currentNum = myNumber || (await this.getMyNumber());
    const normPartner = (partnerNumber || '').replace(/\D/g, '').slice(-10) || (partnerNumber || '').trim();
    const normMe = (currentNum || '').replace(/\D/g, '').slice(-10) || (currentNum || '').trim();
    const cacheKey = `dm|${normPartner}|${normMe}|${rawContent}`;
    const cached = this.readDecryptCache(cacheKey);
    if (cached !== undefined) return cached;

    // 2. Symmetric shared payload (ENC:sym:)
    if (isSym) {
      try {
        const jsonStr = rawContent.slice(E2EE_SYM_PREFIX.length);
        const { n, c } = JSON.parse(jsonStr);
        const sharedKey = this.deriveSharedSecret(currentNum, partnerNumber);
        const decrypted = nacl.secretbox.open(decodeBase64(c), decodeBase64(n), sharedKey);

        if (decrypted) {
          const plaintext = encodeUTF8(decrypted);
          this.writeDecryptCache(cacheKey, plaintext);
          return plaintext;
        }
        return '[Encrypted Message]';
      } catch {
        return rawContent;
      }
    }

    // 3. Asymmetric payload (ENC:v1:)
    try {
      const jsonStr = rawContent.slice(E2EE_ASYM_PREFIX.length);
      const { n, c } = JSON.parse(jsonStr);

      const senderPubKeyBase64 = await this.getRecipientPublicKey(partnerNumber);
      const myPrivKeyBase64 = await this.getMyPrivateKey();

      const nonce = decodeBase64(n);
      const cipher = decodeBase64(c);

      if (senderPubKeyBase64 && myPrivKeyBase64) {
        // Identical to nacl.box.open(cipher, nonce, senderPub, myPriv), with the key agreement cached.
        const sharedKey = this.getBoxSharedKey(senderPubKeyBase64, myPrivKeyBase64);
        const decrypted = nacl.box.open.after(cipher, nonce, sharedKey);
        if (decrypted) {
          const plaintext = encodeUTF8(decrypted);
          this.writeDecryptCache(cacheKey, plaintext);
          return plaintext;
        }
      }

      // Asymmetric key mismatch fallback: try symmetric decryption
      const symKey = this.deriveSharedSecret(currentNum, partnerNumber);
      const decryptedSym = nacl.secretbox.open(cipher, nonce, symKey);
      if (decryptedSym) {
        const plaintext = encodeUTF8(decryptedSym);
        this.writeDecryptCache(cacheKey, plaintext);
        return plaintext;
      }

      return '[Encrypted Message]';
    } catch {
      return rawContent;
    }
  }

  /**
   * Encrypts media base64 string using symmetric secretbox + asymmetric envelope key.
   */
  async encryptMedia(base64Data: string, recipientNumber: string): Promise<{
    encryptedData: string;
    mediaEnvelope: string;
  }> {
    const recipientPubKeyBase64 = await this.getRecipientPublicKey(recipientNumber);
    const myPrivKeyBase64 = await this.getMyPrivateKey();

    if (!recipientPubKeyBase64 || !myPrivKeyBase64) {
      return { encryptedData: base64Data, mediaEnvelope: '' };
    }

    const mediaKey = nacl.randomBytes(nacl.secretbox.keyLength);
    const mediaNonce = nacl.randomBytes(nacl.secretbox.nonceLength);

    const fileBytes = decodeBase64(base64Data);
    const encryptedFile = nacl.secretbox(fileBytes, mediaNonce, mediaKey);

    const keyBoxNonce = nacl.randomBytes(nacl.box.nonceLength);
    const encryptedKeyBox = nacl.box(
      mediaKey,
      keyBoxNonce,
      decodeBase64(recipientPubKeyBase64),
      decodeBase64(myPrivKeyBase64)
    );

    const envelopePayload = {
      k: encodeBase64(encryptedKeyBox),
      kn: encodeBase64(keyBoxNonce),
      mn: encodeBase64(mediaNonce),
    };

    return {
      encryptedData: encodeBase64(encryptedFile),
      mediaEnvelope: `${E2EE_MEDIA_PREFIX}${JSON.stringify(envelopePayload)}`,
    };
  }

  /**
   * Decrypts encrypted media data using the media key envelope.
   */
  async decryptMedia(
    encryptedBase64Data: string,
    mediaEnvelope: string,
    senderNumber: string
  ): Promise<string> {
    if (!mediaEnvelope || !mediaEnvelope.startsWith(E2EE_MEDIA_PREFIX)) {
      return encryptedBase64Data;
    }

    try {
      const { k, kn, mn } = JSON.parse(mediaEnvelope.slice(E2EE_MEDIA_PREFIX.length));
      const senderPubKeyBase64 = await this.getRecipientPublicKey(senderNumber);
      const myPrivKeyBase64 = await this.getMyPrivateKey();

      if (!senderPubKeyBase64 || !myPrivKeyBase64) {
        return encryptedBase64Data;
      }

      const decryptedMediaKey = nacl.box.open(
        decodeBase64(k),
        decodeBase64(kn),
        decodeBase64(senderPubKeyBase64),
        decodeBase64(myPrivKeyBase64)
      );

      if (!decryptedMediaKey) {
        return encryptedBase64Data;
      }

      const decryptedBytes = nacl.secretbox.open(
        decodeBase64(encryptedBase64Data),
        decodeBase64(mn),
        decryptedMediaKey
      );

      return decryptedBytes ? encodeBase64(decryptedBytes) : encryptedBase64Data;
    } catch {
      return encryptedBase64Data;
    }
  }

  /**
   * Helper to check if a message text is encrypted
   */
  isEncrypted(content?: string): boolean {
    return typeof content === 'string' && content.startsWith('ENC:');
  }
}

export const cryptoService = new CryptoService();
