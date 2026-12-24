import {
  aesDecryptAsync,
  aesEncryptAsync,
  AESEncryptionKey,
  AESKeySize,
  AESSealedData,
} from 'expo-crypto';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { getAttachmentUrl } from './mediaService';

/**
 * End-to-end encryption for photos, voice notes and videos.
 *
 * Every file gets its own random AES-256 key. The file is encrypted on the device with native
 * AES-256-GCM before upload, so the server only ever stores ciphertext. The key travels inside the
 * end-to-end encrypted message (see mediaEnvelope.ts), so only the chat participants can read it.
 *
 * Format (chunked AEAD, same construction as Google Tink's streaming AEAD):
 *   header  "E2M1" | chunkSize (uint32 BE)
 *   chunks  iv(12) | ciphertext | tag(16), one per `chunkSize` bytes of plaintext
 * Each chunk is authenticated together with its index and a "last chunk" flag, so chunks cannot be
 * reordered, dropped, or the file truncated without decryption failing.
 *
 * Performance: AES-GCM runs natively, and files are processed 1 MiB at a time through file
 * handles, so a 100 MB video never has to fit in JS memory and the UI thread is never blocked.
 * Decrypted files are cached on disk, so each attachment is downloaded and decrypted once.
 */

const MAGIC = [0x45, 0x32, 0x4d, 0x31]; // "E2M1"
const HEADER_BYTES = 8;
const CHUNK_BYTES = 1024 * 1024;
const IV_BYTES = 12;
const TAG_BYTES = 16;
/** Concurrent download+decrypt jobs, so a screen full of photos does not saturate the device. */
const MAX_PARALLEL_JOBS = 3;
/**
 * Videos may use at most this many of those slots, so voice notes and photos are never stuck
 * waiting behind several multi-megabyte video downloads.
 */
const MAX_PARALLEL_VIDEO_JOBS = 1;

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'video/3gpp': '3gp',
  'audio/m4a': 'm4a',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/aac': 'aac',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
};

const extensionFor = (mime?: string): string =>
  EXTENSIONS[(mime || '').toLowerCase()] || (mime || '').split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'bin';

function chunkAad(index: number, isLast: boolean): Uint8Array {
  const aad = new Uint8Array(5);
  new DataView(aad.buffer).setUint32(0, index);
  aad[4] = isLast ? 1 : 0;
  return aad;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return globalThis.btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = globalThis.atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function cacheDir(name: string): Directory {
  const dir = new Directory(Paths.cache, name);
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

function newFile(dir: Directory, name: string): File {
  const file = new File(dir, name);
  if (file.exists) file.delete();
  file.create();
  return file;
}

/** Encrypts `src` into `dest` chunk by chunk. */
async function encryptFile(src: File, dest: File, key: AESEncryptionKey): Promise<void> {
  const input = src.open(FileMode.ReadOnly);
  const output = dest.open(FileMode.WriteOnly);
  try {
    const header = new Uint8Array(HEADER_BYTES);
    header.set(MAGIC, 0);
    new DataView(header.buffer).setUint32(4, CHUNK_BYTES);
    await output.writeBytes(header);

    const size = input.size ?? 0;
    let read = 0;
    let index = 0;
    do {
      const plain = await input.readBytes(Math.min(CHUNK_BYTES, size - read));
      read += plain.length;
      const isLast = read >= size || plain.length === 0;
      const sealed = await aesEncryptAsync(plain, key, { additionalData: chunkAad(index, isLast) });
      await output.writeBytes(await sealed.combined('bytes'));
      index += 1;
      if (isLast) break;
    } while (true);
  } finally {
    input.close();
    output.close();
  }
}

/** Decrypts `src` into `dest`; throws if any chunk was tampered with, reordered or cut off. */
async function decryptFile(src: File, dest: File, key: AESEncryptionKey): Promise<void> {
  const input = src.open(FileMode.ReadOnly);
  const output = dest.open(FileMode.WriteOnly);
  try {
    const size = input.size ?? 0;
    const header = await input.readBytes(HEADER_BYTES);
    if (header.length !== HEADER_BYTES || MAGIC.some((b, i) => header[i] !== b)) {
      throw new Error('Not an encrypted media file');
    }
    const chunkSize = new DataView(header.buffer, header.byteOffset, HEADER_BYTES).getUint32(4);
    if (chunkSize <= 0 || chunkSize > 16 * 1024 * 1024) {
      throw new Error('Invalid encrypted media header');
    }

    const sealedChunk = chunkSize + IV_BYTES + TAG_BYTES;
    let remaining = size - HEADER_BYTES;
    let index = 0;
    while (remaining > 0) {
      const take = Math.min(sealedChunk, remaining);
      const sealedBytes = await input.readBytes(take);
      if (sealedBytes.length !== take || take < IV_BYTES + TAG_BYTES) {
        throw new Error('Encrypted media is truncated');
      }
      remaining -= take;
      const sealed = AESSealedData.fromCombined(sealedBytes, { ivLength: IV_BYTES, tagLength: TAG_BYTES });
      const plain = await aesDecryptAsync(sealed, key, {
        output: 'bytes',
        additionalData: chunkAad(index, remaining === 0),
      });
      await output.writeBytes(plain);
      index += 1;
    }
    if (index === 0) throw new Error('Encrypted media is empty');
  } finally {
    input.close();
    output.close();
  }
}

// ---------------------------------------------------------------------------------------------
// Upload side
// ---------------------------------------------------------------------------------------------

export interface EncryptedUpload {
  /** Temporary encrypted file to upload; delete it with `discard()` afterwards. */
  uri: string;
  /** Base64 AES-256 key, to be sent inside the end-to-end encrypted message. */
  key: string;
  discard: () => void;
}

export async function encryptForUpload(uri: string): Promise<EncryptedUpload> {
  const key = await AESEncryptionKey.generate(AESKeySize.AES256);
  const out = newFile(cacheDir('e2ee-outgoing'), `${Date.now()}-${Math.random().toString(36).slice(2)}.enc`);
  try {
    await encryptFile(new File(uri), out, key);
  } catch (err) {
    if (out.exists) out.delete();
    throw err;
  }
  return {
    uri: out.uri,
    key: bytesToBase64(await key.bytes()),
    discard: () => {
      try {
        if (out.exists) out.delete();
      } catch {
        // Cache files are cleaned up by the OS eventually.
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Download side: a small store, so every bubble showing the same attachment shares one job
// ---------------------------------------------------------------------------------------------

export type DecryptStatus = 'idle' | 'loading' | 'ready' | 'error';
export interface DecryptState {
  status: DecryptStatus;
  uri?: string;
}

const IDLE: DecryptState = { status: 'idle' };
const states = new Map<string, DecryptState>();
const listeners = new Map<string, Set<() => void>>();
let running = 0;
let runningVideos = 0;
/** Photos and voice notes: small and shown right away, so they go first. */
const fastQueue: (() => void)[] = [];
const videoQueue: (() => void)[] = [];

function setState(url: string, next: DecryptState): void {
  states.set(url, next);
  listeners.get(url)?.forEach((fn) => fn());
}

function plaintextFile(url: string, mime?: string): File {
  // Uploads are named by a random UUID, so the name is a stable, collision-free cache key.
  const base = (url.split('?')[0].split('/').pop() || 'media').replace(/\.enc$/i, '').replace(/[^\w-]/g, '_');
  return new File(cacheDir('e2ee-media'), `${base}.${extensionFor(mime)}`);
}

function startNext(): void {
  while (running < MAX_PARALLEL_JOBS) {
    const next =
      fastQueue.shift() ?? (runningVideos < MAX_PARALLEL_VIDEO_JOBS ? videoQueue.shift() : undefined);
    if (!next) return;
    next();
  }
}

function withSlot<T>(job: () => Promise<T>, isVideo: boolean): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      running += 1;
      if (isVideo) runningVideos += 1;
      job()
        .then(resolve, reject)
        .finally(() => {
          running -= 1;
          if (isVideo) runningVideos -= 1;
          startNext();
        });
    };
    (isVideo ? videoQueue : fastQueue).push(start);
    startNext();
  });
}

/**
 * Current state for an attachment. If it was decrypted in an earlier session the file is still
 * on disk, which is detected synchronously so the media shows without a loading flash.
 */
export function getDecryptState(url: string, mime?: string): DecryptState {
  const known = states.get(url);
  if (known) return known;
  try {
    const file = plaintextFile(url, mime);
    if (file.exists && file.size > 0) {
      const ready: DecryptState = { status: 'ready', uri: file.uri };
      states.set(url, ready);
      return ready;
    }
  } catch {
    // Fall through to idle.
  }
  return IDLE;
}

export function subscribeDecryptState(url: string, listener: () => void): () => void {
  let set = listeners.get(url);
  if (!set) {
    set = new Set();
    listeners.set(url, set);
  }
  set.add(listener);
  return () => {
    set!.delete(listener);
    if (set!.size === 0) listeners.delete(url);
  };
}

/**
 * Stores the sender's own plaintext copy of an attachment it just uploaded, under the same cache
 * name a download would use. The sender then never has to download its own media, and its bubble
 * still shows it after a restart or when the original picker file has been cleaned up.
 */
export async function seedDecryptedCache(url: string, mime: string | undefined, sourceUri: string): Promise<void> {
  try {
    const target = plaintextFile(url, mime);
    if (target.exists && target.size > 0) return;
    const source = new File(sourceUri);
    if (!source.exists) return;
    await source.copy(target, { overwrite: true });
    if (target.exists && target.size > 0) setState(url, { status: 'ready', uri: target.uri });
  } catch {
    // Best effort: without the copy the media is downloaded and decrypted when needed.
  }
}

/** Downloads and decrypts an attachment once; concurrent and repeated calls share the result. */
export function ensureDecrypted(url: string, keyBase64: string, mime?: string): void {
  const current = getDecryptState(url, mime);
  if (current.status === 'loading' || current.status === 'ready') return;
  setState(url, { status: 'loading' });

  withSlot(async () => {
    const target = plaintextFile(url, mime);
    const tmpDir = cacheDir('e2ee-download');
    const encrypted = new File(tmpDir, `${target.name}.enc`);
    const partial = new File(tmpDir, `${target.name}.part`);
    try {
      await File.downloadFileAsync(getAttachmentUrl(url), encrypted, { idempotent: true });
      const key = await AESEncryptionKey.import(base64ToBytes(keyBase64));
      if (partial.exists) partial.delete();
      partial.create();
      await decryptFile(encrypted, partial, key);
      // Only a fully verified file becomes visible under the cache name.
      if (target.exists) target.delete();
      partial.move(target);
      setState(url, { status: 'ready', uri: target.uri });
    } finally {
      // Fresh handles: after move(), `partial` refers to the finished file, which must stay.
      for (const leftover of [`${target.name}.enc`, `${target.name}.part`]) {
        try {
          const file = new File(tmpDir, leftover);
          if (file.exists) file.delete();
        } catch {
          // Ignore cleanup errors.
        }
      }
    }
  }, (mime || '').toLowerCase().startsWith('video/')).catch((err) => {
    console.warn('[mediaCrypto] Could not decrypt attachment:', err);
    setState(url, { status: 'error' });
  });
}
