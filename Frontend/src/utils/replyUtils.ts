import type { ReplyKind, ReplyRef } from '@/services/media/mediaEnvelope';
import { Message } from '@/types/chat';
import { getMessageMediaKind } from './messageMedia';

const LOCATION_TEXT = /^My Location: https:\/\/maps\.google\.com\/\?q=\S+$/i;

/** Whether a message can be replied to: sent, not deleted, not a call entry. */
export function canReplyTo(message: Message): boolean {
  if (message.isDeleted || message.status === 'deleted') return false;
  if (message.status === 'sending' || message.status === 'failed') return false;
  if (message.id.startsWith('local-') || message.id.startsWith('temp-')) return false;
  if ((message.messageType || '').toLowerCase() === 'call') return false;
  return true;
}

/** The quote a reply carries: who wrote the original, what kind it is and its text. */
export function toReplyRef(message: Message): ReplyRef {
  const media = getMessageMediaKind(message);
  const text = (message.text || '').trim();
  const kind: ReplyKind = media ?? (LOCATION_TEXT.test(text) ? 'location' : 'text');
  return { id: message.id, senderId: message.senderId, text: kind === 'location' ? '' : text, kind };
}

const KIND_LABEL: Record<ReplyKind, string> = {
  text: '',
  image: 'Photo',
  video: 'Video',
  audio: 'Voice message',
  doc: 'Document',
  location: 'Location',
};

const KIND_ICON: Record<ReplyKind, string | null> = {
  text: null,
  image: 'image',
  video: 'videocam',
  audio: 'mic',
  doc: 'document-text',
  location: 'location',
};

/** What a quote shows: an icon for attachments, and the caption or the attachment's name. */
export function describeReply(ref: ReplyRef): { icon: string | null; text: string } {
  return {
    icon: KIND_ICON[ref.kind],
    text: ref.text || KIND_LABEL[ref.kind] || 'Message',
  };
}
