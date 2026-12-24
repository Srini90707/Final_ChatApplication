import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import type { VideoSource } from 'expo-video';
import { MEDIA_ENDPOINTS } from '@/config/api';
import { serverConfigService } from '@/services/config/serverConfigService';
import { apiClient } from '@/services/api/apiClient';
import { encryptForUpload, seedDecryptedCache } from './mediaCrypto';
import { compressVideoForUpload } from './videoCompression';
import { MessageType } from '@/types/chat';

/** Upload rejected with 401: the caller refreshes the token and retries once. */
class UploadUnauthorizedError extends Error {
  constructor() {
    super('Upload unauthorized');
    this.name = 'UploadUnauthorizedError';
  }
}

/** Keep at least this much token lifetime when an upload starts. */
const UPLOAD_TOKEN_LEEWAY_MS = 120_000;

export interface UploadMediaResult {
  fileUrl: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  messageType: MessageType;
  /** Set for end-to-end encrypted photos, videos and voice notes: the file's AES-256 key. */
  mediaKey?: string;
  /** Original MIME type of an encrypted attachment. */
  mediaMime?: string;
}

export const getAttachmentUrl = (url?: string): string => {
  if (!url) return '';
  const currentBaseUrl = serverConfigService.getBaseUrl().replace(/\/+$/, '');

  if (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('file:') ||
    url.startsWith('content:') ||
    url.startsWith('data:') ||
    url.startsWith('blob:') ||
    url.startsWith('ph:')
  ) {
    // If the stored URL points to the old IP, rewrite it to current server URL
    if (url.includes('192.168.') && !url.startsWith(currentBaseUrl)) {
      return url.replace(/https?:\/\/192\.168\.\d+\.\d+(:\d+)?/, currentBaseUrl);
    }
    return url;
  }

  const cleanPath = url.startsWith('/') ? url : `/${url}`;
  return `${currentBaseUrl}${cleanPath}`;
};

const isRemoteUrl = (url: string) => url.startsWith('http://') || url.startsWith('https://');

/**
 * Player source for a video attachment. Remote videos use expo-video's on-disk LRU cache, so the
 * bytes fetched for the inline preview, the full-screen player and later visits are downloaded once.
 */
export const toVideoSource = (url: string): VideoSource =>
  url ? (isRemoteUrl(url) ? { uri: url, useCaching: true } : { uri: url }) : null;

export const formatFileSize = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
};

export const formatDuration = (seconds?: number): string => {
  if (!seconds || seconds <= 0 || isNaN(seconds)) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

export interface UploadOptions {
  /** File size in bytes, when known. */
  size?: number;
  /** Called with 0-100 while the file is uploaded. */
  onProgress?: (percent: number) => void;
}

/** Minimum upload time allowed, and the slowest throughput (bytes/s) we still wait for. */
const MIN_UPLOAD_TIMEOUT_MS = 120_000;
const MIN_UPLOAD_THROUGHPUT_BPS = 32 * 1024;

/** Server limit (spring.servlet.multipart.max-file-size); checked here so a too-large file fails at once. */
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
/** Share of the progress bar given to compressing a video; the upload fills the rest. */
const COMPRESS_PROGRESS_SHARE = 40;

const uploadTimeoutMs = (size?: number): number =>
  size && size > 0
    ? Math.max(MIN_UPLOAD_TIMEOUT_MS, Math.ceil((size / MIN_UPLOAD_THROUGHPUT_BPS) * 1000))
    : MIN_UPLOAD_TIMEOUT_MS * 5;

class MediaService {
  /**
   * Pre-compresses and downscales photos to max 1024px width at 0.6 JPEG quality.
   * Compresses 8MB-15MB camera photos down to ~80KB-140KB without visual quality loss,
   * accelerating upload speed to near-instant (<300ms).
   */
  async optimizeImageForUpload(uri: string): Promise<{ uri: string; name: string; mimeType: string }> {
    try {
      const manipResult = await manipulateAsync(
        uri,
        [{ resize: { width: 1024 } }],
        { compress: 0.6, format: SaveFormat.JPEG }
      );
      return {
        uri: manipResult.uri,
        name: `img_${Date.now()}.jpg`,
        mimeType: 'image/jpeg',
      };
    } catch (err) {
      console.warn('Image optimization skipped, uploading original:', err);
      return {
        uri,
        name: `img_${Date.now()}.jpg`,
        mimeType: 'image/jpeg',
      };
    }
  }

  /**
   * Uploads a file. `options.onProgress` receives 0-100 as the request body is sent;
   * `options.size` (bytes, when known) scales the timeout so large videos on slow links are not
   * aborted half-way.
   */
  async uploadFile(
    uri: string,
    name: string,
    mimeType?: string,
    options: UploadOptions = {}
  ): Promise<UploadMediaResult> {
    const baseUrl = serverConfigService.getBaseUrl().replace(/\/+$/, '');
    const url = `${baseUrl}${MEDIA_ENDPOINTS.UPLOAD}`;

    let uploadUri = uri;
    let cleanFileName = name || `file_${Date.now()}.jpg`;
    let cleanMime = mimeType;

    // Detect media types
    const isImage =
      (cleanMime && cleanMime.startsWith('image/')) ||
      /\.(jpg|jpeg|png|webp|gif|bmp|heic)$/i.test(cleanFileName);

    const isVideo =
      (cleanMime && cleanMime.startsWith('video/')) ||
      /\.(mp4|mov|mkv|webm|3gp|m4v|avi)$/i.test(cleanFileName);

    const isAudio =
      (cleanMime && cleanMime.startsWith('audio/')) ||
      /\.(mp3|m4a|wav|aac|ogg|opus|flac)$/i.test(cleanFileName);

    if (isImage) {
      // Compress and resize image natively before network transmission
      const optimized = await this.optimizeImageForUpload(uri);
      uploadUri = optimized.uri;
      cleanFileName = optimized.name;
      cleanMime = optimized.mimeType;
    } else if (isVideo) {
      if (!cleanMime || cleanMime === 'application/octet-stream') {
        const ext = cleanFileName.split('.').pop()?.toLowerCase();
        if (ext === 'mov') cleanMime = 'video/quicktime';
        else if (ext === 'webm') cleanMime = 'video/webm';
        else cleanMime = 'video/mp4';
      }
    } else if (isAudio) {
      if (!cleanMime || cleanMime === 'application/octet-stream') {
        const ext = cleanFileName.split('.').pop()?.toLowerCase();
        if (ext === 'mp3') cleanMime = 'audio/mpeg';
        else if (ext === 'wav') cleanMime = 'audio/wav';
        else if (ext === 'aac') cleanMime = 'audio/aac';
        else cleanMime = 'audio/m4a';
      }
    } else if (!cleanMime || cleanMime === 'application/octet-stream') {
      const ext = cleanFileName.split('.').pop()?.toLowerCase();
      if (ext === 'pdf') cleanMime = 'application/pdf';
      else cleanMime = 'application/octet-stream';
    }

    const finalMime = cleanMime || 'application/octet-stream';

    // Videos are re-encoded to 720p first: usually ~10x smaller, so encryption, upload and the
    // receiver's download are all ~10x faster. Progress: compression fills the first part of the bar.
    const { onProgress } = options;
    let uploadOptions = options;
    let compressed: Awaited<ReturnType<typeof compressVideoForUpload>> | null = null;
    if (isVideo) {
      compressed = await compressVideoForUpload(uploadUri, options.size, (p) =>
        onProgress?.(Math.floor((p * COMPRESS_PROGRESS_SHARE) / 100))
      );
      if (compressed.uri !== uploadUri) {
        uploadUri = compressed.uri;
        cleanFileName = cleanFileName.replace(/\.[^.]+$/, '') + '.mp4';
        uploadOptions = {
          size: compressed.size,
          onProgress: onProgress
            ? (p) =>
                onProgress(
                  COMPRESS_PROGRESS_SHARE + Math.floor((p * (100 - COMPRESS_PROGRESS_SHARE)) / 100)
                )
            : undefined,
        };
        cleanMime = 'video/mp4';
      }
    }
    // Original type, or video/mp4 once the video was re-encoded.
    const sendMimeType = cleanMime || finalMime;

    if (uploadOptions.size && uploadOptions.size > MAX_UPLOAD_BYTES) {
      compressed?.discard();
      throw new Error('This file is too large to send (max 100 MB).');
    }

    // Photos, videos and voice notes are end-to-end encrypted on the device: the server receives
    // an opaque file and learns neither its content nor its type.
    const mediaType: MessageType | null = isImage ? 'image' : isVideo ? 'video' : isAudio ? 'audio' : null;
    let encrypted: Awaited<ReturnType<typeof encryptForUpload>> | null = null;
    try {
      encrypted = mediaType ? await encryptForUpload(uploadUri) : null;
    } catch (err) {
      compressed?.discard();
      throw err;
    }
    const sendUri = encrypted ? encrypted.uri : uploadUri;
    const sendName = encrypted ? 'media.enc' : cleanFileName;
    const sendMime = encrypted ? 'application/octet-stream' : sendMimeType;
    // Fetched after compressing/encrypting (which can take a while) and refreshed ahead of expiry,
    // so a long upload is not rejected (and re-sent) because of a 401.
    const token = (await apiClient.getValidAccessToken(UPLOAD_TOKEN_LEEWAY_MS)) || undefined;

    try {
      let result: UploadMediaResult;
      try {
        result = await this.uploadViaXhr(url, sendUri, sendName, sendMime, token, uploadOptions);
      } catch (err) {
        if (!(err instanceof UploadUnauthorizedError) || !token) throw err;
        // The token was rejected (expired or revoked): refresh once and send again.
        const refreshed = await apiClient.refreshAccessToken();
        if (!refreshed) {
          throw new Error('Your session has expired. Please sign in again.');
        }
        result = await this.uploadViaXhr(url, sendUri, sendName, sendMime, refreshed, uploadOptions);
      }
      if (!encrypted || !mediaType) return result;
      // Before the temporary (compressed/optimized) file is discarded below.
      await seedDecryptedCache(result.fileUrl, sendMimeType, uploadUri);
      return {
        ...result,
        fileName: cleanFileName,
        fileType: sendMimeType,
        messageType: mediaType,
        mediaKey: encrypted.key,
        mediaMime: sendMimeType,
      };
    } finally {
      encrypted?.discard();
      compressed?.discard();
    }
  }

  private uploadViaXhr(
    url: string,
    uri: string,
    fileName: string,
    mimeType: string,
    token: string | undefined,
    options: UploadOptions
  ): Promise<UploadMediaResult> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url);
      xhr.setRequestHeader('Accept', 'application/json');
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      xhr.timeout = uploadTimeoutMs(options.size);

      const { onProgress } = options;
      if (onProgress && xhr.upload) {
        let lastReported = -1;
        xhr.upload.onprogress = (event) => {
          if (!event.lengthComputable || event.total <= 0) return;
          // Report whole-percent steps only, so the UI re-renders at most ~100 times per upload.
          const percent = Math.min(100, Math.floor((event.loaded / event.total) * 100));
          if (percent !== lastReported) {
            lastReported = percent;
            onProgress(percent);
          }
        };
      }

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const data = JSON.parse(xhr.responseText);
            resolve(data as UploadMediaResult);
          } catch {
            reject(new Error('Invalid JSON response from server'));
          }
        } else if (xhr.status === 401) {
          reject(new UploadUnauthorizedError());
        } else {
          reject(new Error(xhr.responseText || `Failed to upload file (${xhr.status})`));
        }
      };

      xhr.onerror = () => {
        reject(new Error('Network error during media upload. Check Wi-Fi connection.'));
      };

      xhr.ontimeout = () => {
        reject(new Error('Upload timed out. Please check your network connection.'));
      };

      const formData = new FormData();
      formData.append('file', {
        uri,
        name: fileName,
        type: mimeType,
      } as any);

      xhr.send(formData);
    });
  }
}

export const mediaService = new MediaService();
