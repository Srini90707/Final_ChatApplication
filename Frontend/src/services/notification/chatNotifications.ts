import { cryptoService } from '@/services/crypto/cryptoService';
import { groupCrypto } from '@/services/crypto/groupCrypto';
import { previewOfDecryptedText, unpackMediaText } from '@/services/media/mediaEnvelope';
import { AndroidImportance, AndroidStyle, AndroidVisibility, notifee } from './notifeeWrapper';

/**
 * Chat message notifications, shared by the foreground (onMessage) and headless background FCM
 * handlers so both behave identically.
 *
 * - The server cannot read end-to-end encrypted text, so it sends the ciphertext and the device
 *   decrypts it here to show the real message (falls back to the server's generic preview).
 * - One notification per chat in Android MessagingStyle: new messages are appended (the last
 *   MAX_STACKED_MESSAGES), like WhatsApp, instead of each one replacing the previous.
 */

export const MESSAGES_CHANNEL_ID = 'messages';

const MAX_STACKED_MESSAGES = 8;
/** Never let a slow key lookup delay the notification: show the generic preview instead. */
const DECRYPT_TIMEOUT_MS = 2500;
const DEDUPE_WINDOW_MS = 60_000;

const MEDIA_LABELS: Record<string, string> = {
  image: '📷',
  video: '🎥',
  audio: '🎤',
  pdf: '📄',
  document: '📄',
};

function mediaIcon(mime: string | undefined, messageType: string): string {
  const m = (mime || '').toLowerCase();
  if (m.startsWith('video/')) return '🎥';
  if (m.startsWith('audio/')) return '🎤';
  if (m.startsWith('image/')) return '📷';
  return MEDIA_LABELS[messageType.toLowerCase()] || '📎';
}

const recentMessageIds = new Map<string, number>();

function alreadyShown(messageId: string): boolean {
  const now = Date.now();
  for (const [id, at] of recentMessageIds) {
    if (now - at > DEDUPE_WINDOW_MS) recentMessageIds.delete(id);
  }
  if (recentMessageIds.has(messageId)) return true;
  recentMessageIds.set(messageId, now);
  return false;
}

/** Ensures the high-importance 'messages' channel exists on Android (idempotent). */
export async function ensureMessagesChannel(): Promise<string> {
  return notifee.createChannel({
    id: MESSAGES_CHANNEL_ID,
    name: 'Messages',
    importance: AndroidImportance.HIGH,
    vibration: true,
    sound: 'default',
  });
}

/**
 * Channels the server names for Meet Safe pushes ('meetsafe', and 'emergency' for SOS / missed
 * check-in). Android shows a push for a channel that does not exist in a low-key fallback channel,
 * so an emergency alert could arrive silently; create them up front (idempotent).
 */
export async function ensureMeetSafeChannels(): Promise<void> {
  await notifee.createChannel({
    id: 'meetsafe',
    name: 'Meet Safe',
    description: 'Meet Safe session updates and check-in reminders',
    importance: AndroidImportance.HIGH,
    visibility: AndroidVisibility.PUBLIC,
    vibration: true,
    sound: 'default',
  });
  await notifee.createChannel({
    id: 'emergency',
    name: 'Emergency alerts',
    description: 'SOS and missed safety check-ins from your friends',
    importance: AndroidImportance.HIGH,
    visibility: AndroidVisibility.PUBLIC,
    vibration: true,
    vibrationPattern: [500, 500, 500, 500, 500, 500],
    sound: 'default',
  });
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      }
    );
  });
}

function isReadable(text: string | null | undefined): text is string {
  return !!text && !text.startsWith('ENC:') && !text.startsWith('[Encrypted');
}

/** The text to show: decrypted locally when possible, otherwise the server's generic preview. */
async function resolveBody(data: Record<string, unknown>): Promise<string> {
  const fallback = str(data.text) || 'New message';
  const ciphertext = str(data.ciphertext);
  if (!ciphertext) return fallback;

  const groupId = str(data.groupId);
  const senderId = str(data.senderId);
  const plaintext = groupId
    ? await withTimeout(groupCrypto.decrypt(ciphertext, groupId), DECRYPT_TIMEOUT_MS)
    : await withTimeout(cryptoService.decryptTextMessage(ciphertext, senderId), DECRYPT_TIMEOUT_MS);
  if (!isReadable(plaintext)) return fallback;

  // Encrypted attachments carry their key inside the text: show only the caption (or a label).
  const unpacked = unpackMediaText(plaintext);
  const caption = unpacked.text.trim();
  if (unpacked.mediaKey) {
    return caption ? `${mediaIcon(unpacked.mediaMime, str(data.messageType))} ${caption}` : previewOfDecryptedText(plaintext);
  }
  const icon = MEDIA_LABELS[str(data.messageType).toLowerCase()];
  if (icon) return `${icon} ${caption}`;
  // Plain text: a shared location becomes "📍 Location" rather than the raw maps link.
  return previewOfDecryptedText(caption);
}

interface StackedMessage {
  text: string;
  timestamp: number;
  person?: { name: string };
}

async function previousMessages(chatId: string): Promise<StackedMessage[]> {
  try {
    const shown = await notifee.getDisplayedNotifications();
    const existing = shown.find((n) => (n.id || n.notification?.id) === chatId);
    const style = existing?.notification?.android?.style;
    if (style?.type === AndroidStyle.MESSAGING && Array.isArray(style.messages)) {
      return style.messages as StackedMessage[];
    }
  } catch {
    // Older OS / not supported: start a fresh stack.
  }
  return [];
}

/**
 * Shows (or updates) the notification for a `chat_message` push. Returns false when it was
 * skipped (missing chat id or duplicate delivery).
 */
export async function displayChatMessageNotification(
  data: Record<string, unknown>,
  fallbackMessageId?: string
): Promise<boolean> {
  const chatId = str(data.chatId) || str(data.senderId);
  if (!chatId) return false;

  const messageId = str(data.messageId) || fallbackMessageId || `msg-${Date.now()}`;
  if (alreadyShown(messageId)) return false;

  const senderName = str(data.senderName) || str(data.senderId) || 'New message';
  const isGroup = !!str(data.groupId);
  const groupName = str(data.groupName) || 'Group';
  const sentAt = Number(str(data.sentAt)) || Date.now();

  const [body] = await Promise.all([resolveBody(data), ensureMessagesChannel()]);
  const messages = [
    ...(await previousMessages(chatId)),
    { text: body, timestamp: sentAt, person: { name: senderName } },
  ].slice(-MAX_STACKED_MESSAGES);

  await notifee.displayNotification({
    id: chatId,
    title: isGroup ? groupName : senderName,
    body: isGroup ? `${senderName}: ${body}` : body,
    data: {
      chatId,
      messageId,
      senderName,
      isGroup: isGroup ? 'true' : 'false',
    },
    android: {
      channelId: MESSAGES_CHANNEL_ID,
      importance: AndroidImportance.HIGH,
      category: 'msg',
      timestamp: sentAt,
      showTimestamp: true,
      style: {
        type: AndroidStyle.MESSAGING,
        person: { name: 'You' },
        messages,
        ...(isGroup ? { title: groupName, group: true } : {}),
      },
      pressAction: { id: 'default' },
      actions: [
        {
          title: 'Reply',
          pressAction: { id: 'reply' },
          input: { placeholder: 'Reply...' },
        },
        {
          title: 'Mark as read',
          pressAction: { id: 'mark-read' },
        },
      ],
    },
  });
  return true;
}

/** Removes a chat's notification (the chat was opened, read, or replied to). */
export async function clearChatNotification(chatId: string | null | undefined): Promise<void> {
  if (!chatId) return;
  await notifee.cancelNotification(chatId).catch(() => {});
  // Direct chats are keyed by the sender's number, which may be formatted differently
  // ("+91…" vs "91…") from the id the chat screen uses: match on the last 10 digits too.
  const digits = chatId.replace(/\D/g, '').slice(-10);
  if (digits.length < 10) return;
  try {
    const shown = await notifee.getDisplayedNotifications();
    await Promise.all(
      shown
        .map((n) => n.id || n.notification?.id || '')
        .filter((id) => id && id !== chatId && id.replace(/\D/g, '').slice(-10) === digits)
        .map((id) => notifee.cancelNotification(id).catch(() => {}))
    );
  } catch {
    // Listing is best effort.
  }
}
