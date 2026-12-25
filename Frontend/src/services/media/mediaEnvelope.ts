/**
 * Carries an attachment's decryption key, and the message being replied to, inside the message text.
 *
 * The packed string is what gets end-to-end encrypted (like any message text), so the key and the
 * quoted text are only readable by the chat participants: the server stores ciphertext and needs no
 * reply fields. After decryption, `unpackMediaText` splits it back into the text shown in the
 * bubble, the key used to decrypt the downloaded file, and the reply.
 *
 * Older app versions read only `c` (text) and `k` (key) and ignore `r`: a reply shows there as a
 * plain message.
 */

/** Invisible separator + version tag: a typed caption can never start with it by accident. */
const PREFIX = '\u2063E2EM1';

export interface MediaKeyFields {
  mediaKey?: string;
  mediaMime?: string;
}

export type ReplyKind = 'text' | 'image' | 'video' | 'audio' | 'doc' | 'location';

/** The message a reply quotes, as it was when the reply was sent. */
export interface ReplyRef {
  id: string;
  senderId: string;
  /** The quoted text or caption, shortened. */
  text: string;
  kind: ReplyKind;
}

export interface EnvelopeFields extends MediaKeyFields {
  replyTo?: ReplyRef;
}

/** Longest quoted text carried in a reply (the bubble shows two lines of it). */
const REPLY_TEXT_MAX = 160;
const REPLY_KINDS: ReplyKind[] = ['text', 'image', 'video', 'audio', 'doc', 'location'];

/** Packs text with an attachment key and/or a reply. Plain text when there is neither. */
export function packMessageText(text: string, fields: EnvelopeFields): string {
  if (!fields.mediaKey && !fields.replyTo) return text;
  const body: Record<string, unknown> = { k: fields.mediaKey || '', m: fields.mediaMime || '', c: text || '' };
  if (fields.replyTo) {
    body.r = {
      i: fields.replyTo.id,
      s: fields.replyTo.senderId,
      t: (fields.replyTo.text || '').slice(0, REPLY_TEXT_MAX),
      y: fields.replyTo.kind,
    };
  }
  return `${PREFIX}${JSON.stringify(body)}`;
}

export function packMediaText(caption: string, mediaKey: string, mediaMime?: string): string {
  return packMessageText(caption, { mediaKey, mediaMime });
}

const parseReply = (raw: unknown): ReplyRef | undefined => {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.i !== 'string' || !r.i) return undefined;
  return {
    id: r.i,
    senderId: typeof r.s === 'string' ? r.s : '',
    text: typeof r.t === 'string' ? r.t.slice(0, REPLY_TEXT_MAX) : '',
    kind: REPLY_KINDS.includes(r.y as ReplyKind) ? (r.y as ReplyKind) : 'text',
  };
};

/** Splits decrypted text into text, key and reply. Plain text (no envelope) is returned unchanged. */
export function unpackMediaText(text: string | null | undefined): { text: string } & EnvelopeFields {
  const value = text || '';
  if (!value.startsWith(PREFIX)) return { text: value };
  try {
    const parsed = JSON.parse(value.slice(PREFIX.length));
    const mediaKey = typeof parsed?.k === 'string' && parsed.k ? parsed.k : undefined;
    const replyTo = parseReply(parsed?.r);
    return {
      text: typeof parsed?.c === 'string' ? parsed.c : '',
      mediaKey,
      mediaMime: typeof parsed?.m === 'string' && parsed.m ? parsed.m : undefined,
      ...(replyTo ? { replyTo } : null),
    };
  } catch {
    return { text: '' };
  }
}

/** Applies decrypted text to a message, extracting the media key and reply when present. */
export function withDecryptedText<T extends { text: string } & EnvelopeFields>(message: T, plaintext: string): T {
  const unpacked = unpackMediaText(plaintext);
  const next: T = { ...message, text: unpacked.text };
  if (unpacked.mediaKey) {
    next.mediaKey = unpacked.mediaKey;
    next.mediaMime = unpacked.mediaMime;
  }
  if (unpacked.replyTo) next.replyTo = unpacked.replyTo;
  return next;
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
