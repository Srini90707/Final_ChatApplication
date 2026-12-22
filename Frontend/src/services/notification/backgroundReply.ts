import { CHAT_ENDPOINTS } from '@/config/api';
import { apiClient } from '@/services/api/apiClient';
import { cryptoService } from '@/services/crypto/cryptoService';
import { groupCrypto } from '@/services/crypto/groupCrypto';
import { storageService } from '@/services/storage/storageService';

const MAX_MESSAGE_LENGTH = 5000;

export interface ReplyResult {
  success: boolean;
  clientMessageId?: string;
  error?: string;
}

/**
 * Headless helper to send a reply directly to the backend REST endpoint.
 * Operates without React hooks, navigation, or UI context so it can safely execute
 * in headless JS tasks when the app is in the background or killed.
 */
export async function sendReplyToServer(chatId: string, rawText: string): Promise<ReplyResult> {
  if (!chatId || !rawText) {
    return { success: false, error: 'INVALID_INPUT' };
  }

  const trimmedText = rawText.trim();
  if (trimmedText.length === 0) {
    return { success: false, error: 'EMPTY_TEXT' };
  }

  const boundedText = trimmedText.slice(0, MAX_MESSAGE_LENGTH);

  try {
    const session = await storageService.getAuthSession();
    if (!session?.token) {
      console.warn('[BackgroundReply] No active auth token found in SecureStore');
      return { success: false, error: 'UNAUTHENTICATED' };
    }

    const myNumber = session.user?.mobileNumber || session.user?.id || '';
    const isGroup = chatId.includes('-') && !chatId.startsWith('+');

    const clientMessageId = `reply-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const payloadWith = (text: string) => ({
      clientMessageId,
      senderId: myNumber,
      receiverId: isGroup ? undefined : chatId,
      groupId: isGroup ? chatId : undefined,
      text,
      messageType: 'text',
      timestamp: new Date().toISOString(),
      status: 'sending',
    });

    if (isGroup) {
      // Never sent in plaintext: if the group key cannot be obtained the reply fails and the user
      // can answer from the app. A stale key is refreshed and the reply re-sent automatically.
      await groupCrypto.sendEncrypted(chatId, boundedText, (cipherText) =>
        apiClient.post(CHAT_ENDPOINTS.MESSAGES, payloadWith(cipherText))
      );
    } else {
      const textToSend = await cryptoService.encryptTextMessage(boundedText, chatId, myNumber);
      await apiClient.post(CHAT_ENDPOINTS.MESSAGES, payloadWith(textToSend));
    }

    return { success: true, clientMessageId };
  } catch (err: any) {
    console.error('[BackgroundReply] Failed to send inline reply:', err?.message || err);
    return { success: false, error: err?.message || 'NETWORK_ERROR' };
  }
}

/**
 * Headless helper to mark all messages in a conversation as read.
 */
export async function markChatAsReadOnServer(chatId: string): Promise<boolean> {
  if (!chatId) return false;

  try {
    const session = await storageService.getAuthSession();
    if (!session?.token) return false;

    await apiClient.post(`${CHAT_ENDPOINTS.MESSAGES}/${encodeURIComponent(chatId)}/read`);
    return true;
  } catch (err: any) {
    console.warn('[BackgroundReply] markChatAsReadOnServer failed:', err?.message || err);
    return false;
  }
}

/**
 * Headless helper to decline an incoming call via REST API without requiring React or WebSocket.
 */
export async function declineCallOnServer(callId: string, reason: string = 'DECLINED'): Promise<boolean> {
  if (!callId) return false;

  try {
    const session = await storageService.getAuthSession();
    if (!session?.token) {
      console.warn('[BackgroundReply] No active session to decline call');
      return false;
    }

    await apiClient.post(`/api/calls/${encodeURIComponent(callId)}/decline`, { reason });
    return true;
  } catch (err: any) {
    console.warn('[BackgroundReply] declineCallOnServer failed:', err?.message || err);
    return false;
  }
}

/**
 * Headless helper to accept an incoming call via REST API without requiring WebSocket.
 */
export async function acceptCallOnServer(callId: string): Promise<any | null> {
  if (!callId) return null;

  try {
    const session = await storageService.getAuthSession();
    if (!session?.token) {
      console.warn('[BackgroundReply] No active session to accept call');
      return null;
    }

    const data = await apiClient.post(`/api/calls/${encodeURIComponent(callId)}/accept`);
    return data;
  } catch (err: any) {
    console.warn('[BackgroundReply] acceptCallOnServer failed:', err?.message || err);
    return null;
  }
}
