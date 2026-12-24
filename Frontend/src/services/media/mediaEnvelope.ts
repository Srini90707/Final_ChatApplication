/**
 * Carries an attachment's decryption key inside the message text.
 *
 * The packed string is what gets end-to-end encrypted (like any message text), so the key is only
 * readable by the chat participants. After decryption, `unpackMediaText` splits it back into the
 * caption shown in the bubble and the key used to decrypt the downloaded file.
 */

/** Invisible separator + version tag: a typed caption can never start with it by accident. */
const PREFIX = '\u2063E2EM1';

export interface MediaKeyFields {
  mediaKey?: string;
  mediaMime?: string;
}

export function packMediaText(caption: string, mediaKey: string, mediaMime?: string): string {
  return `${PREFIX}${JSON.stringify({ k: mediaKey, m: mediaMime || '', c: caption || '' })}`;
}

/** Splits decrypted text into caption + key. Plain text (no envelope) is returned unchanged. */
export function unpackMediaText(text: string | null | undefined): { text: string } & MediaKeyFields {
  const value = text || '';
  if (!value.startsWith(PREFIX)) return { text: value };
  try {
    const parsed = JSON.parse(value.slice(PREFIX.length));
    const mediaKey = typeof parsed?.k === 'string' && parsed.k ? parsed.k : undefined;
    return {
      text: typeof parsed?.c === 'string' ? parsed.c : '',
      mediaKey,
      mediaMime: typeof parsed?.m === 'string' && parsed.m ? parsed.m : undefined,
    };
  } catch {
    return { text: '' };
  }
}

/** Applies decrypted text to a message, extracting the media key when present. */
export function withDecryptedText<T extends { text: string } & MediaKeyFields>(message: T, plaintext: string): T {
  const unpacked = unpackMediaText(plaintext);
  if (!unpacked.mediaKey) return { ...message, text: unpacked.text };
  return { ...message, text: unpacked.text, mediaKey: unpacked.mediaKey, mediaMime: unpacked.mediaMime };
}

const SHARED_LOCATION_TEXT = /^My Location: https:\/\/maps\.google\.com\/\?q=\S+$/i;

/** One-line preview of decrypted text: the caption, or a label for an uncaptioned attachment. */
export function previewOfDecryptedText(text: string | null | undefined): string {
  const unpacked = unpackMediaText(text);
  // "Current Location" messages are sent as "My Location: <maps link>".
  if (!unpacked.mediaKey && SHARED_LOCATION_TEXT.test(unpacked.text.trim())) return '📍 Location';
  if (!unpacked.mediaKey || unpacked.text.trim()) return unpacked.text;
  const mime = (unpacked.mediaMime || '').toLowerCase();
  if (mime.startsWith('video/')) return '🎥 Video';
  if (mime.startsWith('audio/')) return '🎤 Voice message';
  return '📷 Photo';
}
