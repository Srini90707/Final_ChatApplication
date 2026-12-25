import { Message } from '@/types/chat';

/** Encrypted videos up to this size download automatically; larger ones on tap. */
export const AUTO_DOWNLOAD_VIDEO_BYTES = 16 * 1024 * 1024;

export type MessageMediaKind = 'video' | 'audio' | 'image' | 'doc';

const VIDEO_EXT = /\.(mp4|mov|mkv|webm|3gp|m4v|avi)$/i;
const AUDIO_EXT = /\.(mp3|m4a|wav|aac|ogg|opus|flac)$/i;
const IMAGE_EXT = /\.(jpg|jpeg|png|webp|gif|bmp|heic)$/i;

type MediaFields = Pick<Message, 'messageType' | 'attachmentUrl' | 'attachmentName'>;

const matches = (message: MediaFields, ext: RegExp) =>
  (!!message.attachmentUrl && ext.test(message.attachmentUrl)) ||
  (!!message.attachmentName && ext.test(message.attachmentName));

/** What kind of attachment a message carries, from its type or else its file name; null if none. */
export function getMessageMediaKind(message: MediaFields): MessageMediaKind | null {
  if (message.messageType === 'video' || matches(message, VIDEO_EXT)) return 'video';
  if (message.messageType === 'audio' || matches(message, AUDIO_EXT)) return 'audio';
  if (message.messageType === 'image' || matches(message, IMAGE_EXT)) return 'image';
  if (message.messageType === 'pdf' || message.messageType === 'document' || !!message.attachmentUrl) {
    return 'doc';
  }
  return null;
}

/** Photos and videos that the chat's media gallery can show (sent, not deleted, with a file). */
export function isGalleryMedia(message: Message): boolean {
  if (!message.attachmentUrl) return false;
  if (message.isDeleted || message.status === 'deleted') return false;
  if (message.status === 'sending' || message.status === 'failed') return false;
  const kind = getMessageMediaKind(message);
  return kind === 'image' || kind === 'video';
}
