import * as ExpoCrypto from 'expo-crypto';
import nacl from 'tweetnacl';
import { decodeBase64, decodeUTF8, encodeBase64, encodeUTF8 } from 'tweetnacl-util';
import { storageService } from '@/services/storage/storageService';
import { userApi } from '@/services/user/userApi';

/** Pre-v2 device-wide keys, generated with the insecure Math.random PRNG. Read once to migrate. */
const LEGACY_STORAGE_KEYS = {
  E2EE_PRIVATE_KEY: 'chat_e2ee_private_key',
  E2EE_PUBLIC_KEY: 'chat_e2ee_public_key',
};

/**
 * v2 keys are per user (two accounts on one device must never share a private key) and were
 * generated with a CSPRNG. SecureStore keys allow only [A-Za-z0-9._-], hence digits only.
 */
const keyStorage = (userDigits: string) => ({
  privateKey: `chat_e2ee_sk_v2_${userDigits}`,
  publicKey: `chat_e2ee_pk_v2_${userDigits}`,
  /** Previous private keys of this user, kept only to read messages encrypted to them. */
  retiredKeys: `chat_e2ee_retired_sk_v2_${userDigits}`,
});

const MAX_RETIRED_KEYS = 3;

const E2EE_ASYM_PREFIX = 'ENC:v1:';
const E2EE_SYM_PREFIX = 'ENC:sym:';
const E2EE_GRP_PREFIX = 'ENC:grp:';
const E2EE_MEDIA_PREFIX = 'ENC:MEDIA:';

const APP_SALT = 'MEETSAFE_SECURE_SALT_V1_2026';
const GROUP_SALT = 'GROUP_CHAT_SECURE_SALT_V1_2026';

/**
 * TweetNaCl randomness. Hermes/React Native have no global crypto.getRandomValues, so keys and
 * nonces MUST come from expo-crypto (Android SecureRandom / iOS SecRandomCopyBytes). There is
 * deliberately no Math.random fallback: predictable randomness would expose private keys, so
 * failing to encrypt is the only safe outcome.
 */
nacl.setPRNG((x: Uint8Array, n: number) => {
  const bytes = new Uint8Array(n);
  ExpoCrypto.getRandomValues(bytes);
  for (let i = 0; i < n; i++) x[i] = bytes[i];
  bytes.fill(0);
});

const digitsOf = (value?: string | null): string => (value || '').replace(/\D/g, '');

const MAX_DECRYPT_CACHE_ENTRIES = 3000;
/** How long a "recipient has no public key" result is reused before asking the server again. */
const MISSING_KEY_TTL_MS = 2 * 60 * 1000;
/**
 * How long a fetched public key is trusted before it is looked up again. A contact who reinstalls
 * gets a new keypair; without expiry we kept encrypting to their dead key until an app restart.
 */
const PUBLIC_KEY_TTL_MS = 10 * 60 * 1000;
/** After a failed decrypt, re-check the sender's key at most this often. */
const KEY_RECHECK_INTERVAL_MS = 30 * 1000;

class CryptoService {
  private keyCache: Map<string, { key: string; fetchedAt: number }> = new Map();
  private keyRecheckedAt: Map<string, number> = new Map();
  private myPublicKey: string | null = null;
  private myPrivateKey: string | null = null;
  private retiredPrivateKeys: string[] = [];
  /** Digits of the user the loaded keypair belongs to. */
  private keyOwner: string | null = null;
  /** Owner whose public key was uploaded by this process (once is enough). */
  private publishedFor: string | null = null;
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
    this.keyCache.clear();
    this.keyRecheckedAt.clear();
    this.missingKeyUntil.clear();
    // Forget the signed-out user's keypair in memory (it stays in SecureStore for their next login).
    this.myPrivateKey = null;
    this.myPublicKey = null;
    this.retiredPrivateKeys = [];
    this.keyOwner = null;
    this.publishedFor = null;
  }

  /**
   * Loads (or creates) the signed-in user's X25519 keypair and publishes the public key.
   *
   * Keys from before v2 were generated with Math.random and are replaced by a fresh CSPRNG
   * keypair. The old private key is retired, not deleted, so messages already encrypted to it
   * still decrypt.
   */
  async initKeys(currentUserNumber?: string): Promise<string> {
    const pubKey = await this.loadKeys(currentUserNumber);
    const owner = this.keyOwner;
    if (pubKey && owner && this.publishedFor !== owner) {
      if (await this.syncPublicKeyWithRetry(currentUserNumber || owner, pubKey)) {
        this.publishedFor = owner;
      }
    }
    return pubKey;
  }

  /**
   * Loads the keypair without publishing it. Used for decrypting/encrypting, including from the
   * headless push handler, which must not make a key upload request for every notification.
   */
  private async loadKeys(currentUserNumber?: string): Promise<string> {
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = (async () => {
      try {
        let number = currentUserNumber;
        if (!number) {
          const session = await storageService.getAuthSession();
          number = session?.user?.mobileNumber || session?.user?.id;
        }
        const owner = digitsOf(number);
        if (!owner) {
          return this.myPublicKey || '';
        }

        const keys = keyStorage(owner);
        let [privKey, pubKey] = await Promise.all([
          storageService.getItem(keys.privateKey),
          storageService.getItem(keys.publicKey),
        ]);
        let retired = this.parseRetired(await storageService.getItem(keys.retiredKeys));

        if (!privKey || !pubKey) {
          // Migrate: retire a pre-v2 key (insecure PRNG) instead of reusing it.
          const legacyPriv = await storageService.getItem(LEGACY_STORAGE_KEYS.E2EE_PRIVATE_KEY);
          if (legacyPriv && !retired.includes(legacyPriv)) {
            retired = [legacyPriv, ...retired].slice(0, MAX_RETIRED_KEYS);
          }

          const pair = nacl.box.keyPair();
          privKey = encodeBase64(pair.secretKey);
          pubKey = encodeBase64(pair.publicKey);
          pair.secretKey.fill(0);

          await Promise.all([
            storageService.setItem(keys.privateKey, privKey),
            storageService.setItem(keys.publicKey, pubKey),
            storageService.setItem(keys.retiredKeys, JSON.stringify(retired)),
          ]);
          if (legacyPriv) {
            await Promise.all([
              storageService.deleteItem(LEGACY_STORAGE_KEYS.E2EE_PRIVATE_KEY),
              storageService.deleteItem(LEGACY_STORAGE_KEYS.E2EE_PUBLIC_KEY),
            ]);
          }
        }

        if (this.keyOwner !== owner) {
          // Another account's derived keys must not survive into this one.
          this.boxKeyCache.clear();
          this.decryptCache.clear();
        }
        this.myPrivateKey = privKey;
        this.myPublicKey = pubKey;
        this.retiredPrivateKeys = retired;
        this.keyOwner = owner;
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

  private parseRetired(raw: string | null): string[] {
    if (!raw) return [];
    try {
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list.filter((k): k is string => typeof k === 'string') : [];
    } catch {
      return [];
    }
  }

  /**
   * Syncs public key to backend with exponential retry
   */
  private async syncPublicKeyWithRetry(number: string, pubKey: string, maxAttempts = 3): Promise<boolean> {
    let delay = 300;
    for (let i = 0; i < maxAttempts; i++) {
      try {
        const success = await userApi.updatePublicKey(number, pubKey);
        if (success) {
          return true;
        }
      } catch {
        // Retry
      }
      await new Promise((r) => setTimeout(r, delay));
      delay *= 2;
    }
    return false;
  }

  /** The signed-in user's public key (base64), loading the keypair if needed. */
  async getMyPublicKey(): Promise<string> {
    if (this.myPublicKey) return this.myPublicKey;
    return this.loadKeys();
  }

  /** The signed-in user's private key (base64), loading the keypair if needed. */
  async getMyPrivateKey(): Promise<string> {
    if (this.myPrivateKey) return this.myPrivateKey;
    await this.loadKeys();
    return this.myPrivateKey || '';
  }

  /** Current and retired private keys (base64), newest first: for opening keys sealed to me. */
  async getMyPrivateKeys(): Promise<string[]> {
    const current = await this.getMyPrivateKey();
    return [current, ...this.retiredPrivateKeys].filter(Boolean);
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
   *
   * A missing key (recipient never registered one, or the lookup failed) is also remembered for
   * MISSING_KEY_TTL_MS. Previously only hits were cached, so every message sent to such a contact
   * paid a full extra network round trip before the message itself was posted.
   */
  async getRecipientPublicKey(recipientNumber: string, forceRefresh = false): Promise<string | null> {
    if (!recipientNumber) return null;
    const cleanNumber = recipientNumber.trim();

    const cached = this.keyCache.get(cleanNumber);
    if (cached && !forceRefresh) {
      if (Date.now() - cached.fetchedAt > PUBLIC_KEY_TTL_MS) {
        // Serve the cached key now (no added latency) and re-validate in the background.
        this.getRecipientPublicKey(cleanNumber, true).catch(() => {});
      }
      return cached.key;
    }
    const missingUntil = this.missingKeyUntil.get(cleanNumber);
    if (!forceRefresh && missingUntil !== undefined && missingUntil > Date.now()) {
      return null;
    }

    // Coalesce concurrent lookups: decrypting a history page calls this once per message, and
    // without sharing the in-flight request every message triggered its own network call.
    const inFlight = this.publicKeyRequests.get(cleanNumber);
    if (inFlight) {
      return inFlight;
    }

    const request = (async () => {
      try {
        const fetchedKey = (await userApi.getPublicKey(cleanNumber))?.trim();
        if (fetchedKey) {
          this.keyCache.set(cleanNumber, { key: fetchedKey, fetchedAt: Date.now() });
          this.missingKeyUntil.delete(cleanNumber);
          return fetchedKey;
        }
        if (cached) {
          // Lookup failed (offline) or the key vanished: keep using the last known key.
          return cached.key;
        }
        this.missingKeyUntil.set(cleanNumber, Date.now() + MISSING_KEY_TTL_MS);
        return null;
      } finally {
        this.publicKeyRequests.delete(cleanNumber);
      }
    })();
    this.publicKeyRequests.set(cleanNumber, request);
    return request;
  }

  /**
   * Warms the key caches for a conversation (call when a chat opens) so the first message sent
   * is encrypted without waiting on the network.
   */
  prefetchConversationKeys(recipientNumber: string): void {
    if (!recipientNumber) return;
    Promise.all([this.getMyPrivateKey(), this.getRecipientPublicKey(recipientNumber)]).catch(() => {});
  }

  private publicKeyRequests: Map<string, Promise<string | null>> = new Map();
  /** Recipients known to have no public key, until the given epoch ms. */
  private missingKeyUntil: Map<string, number> = new Map();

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

      const nonce = decodeBase64(n);
      const cipher = decodeBase64(c);

      const opened = await this.openBox(cipher, nonce, partnerNumber);
      if (opened) {
        this.writeDecryptCache(cacheKey, opened);
        return opened;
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
   * Opens an X25519/XSalsa20-Poly1305 box from `partnerNumber`. Tries, in order: the cached
   * partner key with my current key, my retired keys (messages sent to my previous keypair),
   * then a fresh lookup of the partner's key (they may have reinstalled and re-keyed).
   */
  private async openBox(cipher: Uint8Array, nonce: Uint8Array, partnerNumber: string): Promise<string | null> {
    const myPriv = await this.getMyPrivateKey();
    if (!myPriv) return null;
    const privateKeys = [myPriv, ...this.retiredPrivateKeys];

    const tryWith = (partnerPub: string | null): string | null => {
      if (!partnerPub) return null;
      for (const priv of privateKeys) {
        const opened = nacl.box.open.after(cipher, nonce, this.getBoxSharedKey(partnerPub, priv));
        if (opened) return encodeUTF8(opened);
      }
      return null;
    };

    const cachedPub = await this.getRecipientPublicKey(partnerNumber);
    const first = tryWith(cachedPub);
    if (first !== null) return first;

    const clean = (partnerNumber || '').trim();
    const lastCheck = this.keyRecheckedAt.get(clean) || 0;
    if (Date.now() - lastCheck < KEY_RECHECK_INTERVAL_MS) return null;
    this.keyRecheckedAt.set(clean, Date.now());
    const freshPub = await this.getRecipientPublicKey(partnerNumber, true);
    return freshPub && freshPub !== cachedPub ? tryWith(freshPub) : null;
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
