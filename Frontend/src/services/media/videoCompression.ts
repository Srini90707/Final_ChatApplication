import { File } from 'expo-file-system';

/**
 * On-device video compression before upload (WhatsApp-style, H.264 at up to 720p).
 *
 * Phone cameras record at 15-45 Mbps, so a 1-minute clip is 100+ MB: slow to encrypt, upload and
 * download, and over the server's 100 MB limit. Re-encoding to 720p at ~1.2-2 Mbps brings that
 * minute down to roughly 9-15 MB with quality that still looks good on a phone screen.
 *
 * The native compressor exists only in builds made after react-native-compressor was added. It
 * throws when imported into an older build, so it is loaded lazily and, when missing, videos are
 * uploaded as they are instead of failing.
 */

type CompressorModule = typeof import('react-native-compressor');

/** Longest edge of the output video: 1280 = 720p. */
const MAX_EDGE = 1280;
/** Smallest longest edge worth compressing to; below this the original is sent instead. */
const MIN_EDGE = 640;
/**
 * Many Android hardware H.264 encoders write green blocks/stripes into frames whose width or
 * height is not a multiple of 16 (the macroblock size). The compressor only rounds to even, so the
 * output size is chosen here to be 16-aligned.
 */
const MACROBLOCK = 16;
/** Smaller videos are already cheap to send; re-encoding them would only cost time and quality. */
const SKIP_BELOW_BYTES = 4 * 1024 * 1024;

let cached: CompressorModule | null | undefined;

function loadCompressor(): CompressorModule | null {
  if (cached !== undefined) return cached;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = require('react-native-compressor') as CompressorModule;
  } catch (err) {
    console.warn('[videoCompression] Native compressor unavailable, sending original video:', err);
    cached = null;
  }
  return cached;
}

// Mirrors the compressor's own sizing (VideoCompressionProfile.kt), so the output size is known
// before compressing.
const evenDimension = (value: number): number => {
  const positive = Math.max(2, value);
  return positive % 2 === 0 ? positive : positive - 1;
};

function outputSize(width: number, height: number, maxSize: number): [number, number] {
  const w = evenDimension(width);
  const h = evenDimension(height);
  const longSide = Math.max(w, h);
  if (longSide <= maxSize) return [w, h];
  const scale = maxSize / longSide;
  return [evenDimension(Math.round(w * scale)), evenDimension(Math.round(h * scale))];
}

/**
 * The largest `maxSize` up to MAX_EDGE whose output is 16-aligned on both sides, or null when
 * there is none (then the video is sent uncompressed rather than risk corrupted frames).
 */
function alignedMaxSize(width: number, height: number): number | null {
  for (let maxSize = Math.min(MAX_EDGE, Math.max(width, height)); maxSize >= MIN_EDGE; maxSize -= 2) {
    const [w, h] = outputSize(width, height, maxSize);
    if (w % MACROBLOCK === 0 && h % MACROBLOCK === 0) return maxSize;
  }
  return null;
}

const toFileUri = (path: string): string => (path.startsWith('/') ? `file://${path}` : path);

const fileSize = (uri: string): number | undefined => {
  try {
    const file = new File(uri);
    return file.exists ? file.size : undefined;
  } catch {
    return undefined;
  }
};

export interface CompressedVideo {
  uri: string;
  size?: number;
  /** Deletes the compressed copy; a no-op when the original was kept. */
  discard: () => void;
}

/**
 * Returns a compressed copy of the video, or the original when compression is unavailable, not
 * worth it, fails, or would not make the file smaller. `onProgress` receives 0-100.
 */
export async function compressVideoForUpload(
  uri: string,
  size: number | undefined,
  onProgress?: (percent: number) => void
): Promise<CompressedVideo> {
  const original: CompressedVideo = { uri, size, discard: () => {} };
  const knownSize = size ?? fileSize(uri);
  if (knownSize !== undefined && knownSize < SKIP_BELOW_BYTES) return original;

  const compressor = loadCompressor();
  if (!compressor) return original;
  const { Video } = compressor;

  try {
    const meta = await compressor.getVideoMetaData(uri);
    const width = Math.round(Number(meta?.width) || 0);
    const height = Math.round(Number(meta?.height) || 0);
    const maxSize = width > 0 && height > 0 ? alignedMaxSize(width, height) : null;
    if (!maxSize) {
      console.warn('[videoCompression] No safe output size, sending original video:', width, height);
      return original;
    }
    let lastReported = -1;
    const out = toFileUri(
      await Video.compress(
        uri,
        { compressionMethod: 'auto', maxSize, progressDivider: 2 },
        (progress) => {
          const percent = Math.min(100, Math.max(0, Math.round(progress * 100)));
          if (percent !== lastReported) {
            lastReported = percent;
            onProgress?.(percent);
          }
        }
      )
    );
    if (out === uri) return original;

    const outSize = fileSize(out);
    const discard = () => {
      try {
        const file = new File(out);
        if (file.exists) file.delete();
      } catch {
        // Cache files are cleaned up by the OS eventually.
      }
    };
    // A source already encoded at a low bitrate can come out larger: keep the smaller file.
    if (!outSize || (knownSize !== undefined && outSize >= knownSize)) {
      discard();
      return original;
    }
    return { uri: out, size: outSize, discard };
  } catch (err) {
    console.warn('[videoCompression] Compression failed, sending original video:', err);
    return original;
  }
}
