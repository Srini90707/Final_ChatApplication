import { Message } from '@/types/chat';
import { toDayKey } from './dateUtils';
import { callLogPreview, isCallLogMessage, parseCallLog } from './callLog';

export { isSameDay } from './dateUtils';

/**
 * Stable identity for a message across its lifecycle.
 *
 * An optimistic message starts with a local id ("local-…") that is replaced by the server id once
 * sent. Keying list rows by `id` made React unmount and remount the bubble at that moment (a
 * visible blink). The client id is assigned once and echoed back by the server, so it is stable.
 */
export function getMessageKey(message: Pick<Message, 'id' | 'clientMessageId'>): string {
  return message.clientMessageId || message.id;
}

const MEDIA_PREVIEW_LABELS: Record<string, string> = {
  image: '📷 Photo',
  video: '🎥 Video',
  audio: '🎤 Audio',
  pdf: '📄 PDF',
  document: '📄 Document',
};

/**
 * Conversation-list preview for a (decrypted) message. Shared by the initial server load and live
 * WebSocket updates so both always render the same text. Media without a caption gets a label
 * instead of an empty preview.
 */
export function getPreviewText(
  message: Pick<Message, 'text' | 'messageType' | 'isDeleted' | 'attachmentUrl'>,
  /** Whether the viewer sent it: call entries read "Voice call · No answer" vs "Missed voice call". */
  isOutgoing = false
): string {
  if (message.isDeleted) return 'This message was deleted';
  if (isCallLogMessage(message)) {
    const call = parseCallLog(message);
    return call ? callLogPreview(call, isOutgoing) : '📞 Call';
  }
  const text = (message.text || '').trim();
  if (text) return text;
  const type = (message.messageType || '').toLowerCase();
  if (MEDIA_PREVIEW_LABELS[type]) return MEDIA_PREVIEW_LABELS[type];
  return message.attachmentUrl ? '📎 Attachment' : '';
}

export function generateMessageId(): string {
  return `msg-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
}

export function sanitizeMessageText(text: string): string {
  return text.trim();
}

export function isValidMessage(text: string): boolean {
  return sanitizeMessageText(text).length > 0;
}

export interface DateGroupedMessages {
  dateKey: string;
  dateLabel: string;
  messages: Message[];
}

export type TimelineItem =
  | { type: 'date'; id: string; date: string }
  | { type: 'message'; id: string; message: Message };

/**
 * Transforms a chronological message list into timeline items including date separators
 */
export function buildTimelineItems(messages: Message[]): TimelineItem[] {
  const items: TimelineItem[] = [];
  let lastDateStr = '';

  messages.forEach((msg) => {
    // Same UTC-aware parsing as the separator label, so a message is grouped under the day shown.
    const dateStr = toDayKey(msg.timestamp);
    const key = getMessageKey(msg);

    if (dateStr && dateStr !== lastDateStr) {
      items.push({
        type: 'date',
        id: `date-sep-${dateStr}-${key}`,
        date: msg.timestamp,
      });
      lastDateStr = dateStr;
    }

    items.push({
      type: 'message',
      id: key,
      message: msg,
    });
  });

  return items;
}
