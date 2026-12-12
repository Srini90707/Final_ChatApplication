import notifee, { AndroidImportance, EventType, Notification } from './notifeeWrapper';
import {
  getMessaging,
  onMessage,
  type RemoteMessage,
} from './firebaseMessagingWrapper';
import { isChatActive } from './activeChatTracker';
import { chatMuteApi } from '@/services/chat/chatMuteApi';
import { ensureMessagesChannel } from './backgroundHandlers';
import {
  declineCallOnServer,
  markChatAsReadOnServer,
  sendReplyToServer,
} from './backgroundReply';

let isForegroundConfigured = false;
let navigationCallback: ((chatId: string) => void) | null = null;
let callLaunchCallback: ((callData: any) => void) | null = null;
const recentlyDisplayedMessageIds = new Set<string>();

export const setNotificationNavigationHandler = (handler: (chatId: string) => void) => {
  navigationCallback = handler;
};

export const setNotificationCallHandler = (handler: (callData: any) => void) => {
  callLaunchCallback = handler;
};

/**
 * Request notification permissions on Android 13+ and iOS.
 * Safe to call at login or when reaching the main screen.
 */
export async function requestNotificationPermission(): Promise<boolean> {
  try {
    const settings = await notifee.requestPermission();
    return settings.authorizationStatus >= 1;
  } catch (err) {
    console.warn('[NotifeeService] Failed to request notification permission:', err);
    return false;
  }
}

/**
 * Configure foreground FCM and Notifee listeners.
 */
export function setupNotifeeForeground(
  onNavigateToChat?: (chatId: string) => void,
  onOpenCall?: (callData: any) => void
): () => void {
  if (onNavigateToChat) {
    navigationCallback = onNavigateToChat;
  }
  if (onOpenCall) {
    callLaunchCallback = onOpenCall;
  }

  if (isForegroundConfigured) {
    return () => { };
  }
  isForegroundConfigured = true;

  // 1. Listen for foreground FCM data-only messages
  const unsubscribeMessaging = onMessage(getMessaging(), async (remoteMessage: RemoteMessage) => {
    const data = remoteMessage?.data;
    if (!data) return;

    if (data.type === 'call_cancelled') {
      const callId = data.callId as string;
      if (callId) {
        await notifee.cancelNotification(callId);
      }
      return;
    }

    if (data.type !== 'chat_message') {
      return;
    }

    const chatId = (data.chatId as string) || (data.senderId as string);
    const messageId = (data.messageId as string) || remoteMessage.messageId || `msg-${Date.now()}`;
    const senderName = (data.senderName as string) || (data.senderId as string) || 'New Message';
    const text = (data.text as string) || 'New message';

    if (!chatId) return;

    // Suppress notification if user is actively in this conversation or if chat is muted
    if (isChatActive(chatId) || chatMuteApi.isChatMutedLocally(chatId)) {
      return;
    }

    // Deduplicate: prevent showing the same message notification twice
    if (recentlyDisplayedMessageIds.has(messageId)) {
      return;
    }
    recentlyDisplayedMessageIds.add(messageId);
    setTimeout(() => recentlyDisplayedMessageIds.delete(messageId), 15000);

    await ensureMessagesChannel();

    await notifee.displayNotification({
      id: chatId,
      title: senderName,
      body: text,
      data: {
        chatId,
        messageId,
        senderName,
      },
      android: {
        channelId: 'messages',
        importance: AndroidImportance.HIGH,
        pressAction: {
          id: 'default',
        },
        actions: [
          {
            title: 'Reply',
            pressAction: {
              id: 'reply',
            },
            input: {
              placeholder: 'Reply...',
            },
          },
          {
            title: 'Mark as read',
            pressAction: {
              id: 'mark-read',
            },
          },
        ],
      },
    });
  });

  // 2. Listen for foreground Notifee events (press body, inline reply, call actions)
  const unsubscribeNotifee = notifee.onForegroundEvent(async ({ type, detail }) => {
    const nData = detail.notification?.data;
    const actionId = detail.pressAction?.id;

    // Handle Call Notifications
    if (nData?.type === 'incoming_call') {
      const callId = (nData.callId as string) || detail.notification?.id;

      if (actionId === 'decline-call') {
        if (callId) {
          await declineCallOnServer(callId, 'DECLINED');
          await notifee.cancelNotification(callId);
        }
        return;
      }

      if (actionId === 'accept-call' || actionId === 'full-screen-call' || type === EventType.PRESS) {
        if (callId) {
          await notifee.cancelNotification(callId);
        }
        if (callLaunchCallback) {
          callLaunchCallback(nData);
        }
        return;
      }
    }

    // Handle Chat Notifications
    const chatId = (nData?.chatId as string) || detail.notification?.id;
    if (!chatId) return;

    if (type === EventType.PRESS) {
      if (navigationCallback) {
        navigationCallback(chatId);
      }
      await notifee.cancelNotification(chatId);
    } else if (type === EventType.ACTION_PRESS) {
      if (actionId === 'reply') {
        let replyText = '';
        if (typeof detail.input === 'string') {
          replyText = detail.input;
        } else if (detail.input && typeof (detail.input as any).text === 'string') {
          replyText = (detail.input as any).text;
        }

        if (!replyText || replyText.trim().length === 0) {
          return;
        }

        const result = await sendReplyToServer(chatId, replyText);

        if (result.success) {
          await notifee.cancelNotification(chatId);
        } else {
          await ensureMessagesChannel();
          await notifee.displayNotification({
            id: chatId,
            title: detail.notification?.title || 'Chat',
            body: 'Failed to send. Tap to retry.',
            data: detail.notification?.data,
            android: {
              channelId: 'messages',
              importance: AndroidImportance.HIGH,
              pressAction: {
                id: 'default',
              },
              actions: [
                {
                  title: 'Retry',
                  pressAction: {
                    id: 'reply',
                  },
                  input: {
                    placeholder: 'Reply...',
                  },
                },
              ],
            },
          });
        }
      } else if (actionId === 'mark-read') {
        await markChatAsReadOnServer(chatId);
        await notifee.cancelNotification(chatId);
      }
    }
  });

  return () => {
    unsubscribeMessaging();
    unsubscribeNotifee();
    isForegroundConfigured = false;
  };
}

/**
 * Check if the app was launched by tapping a notification from a killed state.
 */
export async function checkInitialNotification(
  onOpenChat: (chatId: string) => void,
  onOpenCall?: (callData: any) => void
): Promise<void> {
  try {
    const initialNotification = await notifee.getInitialNotification();
    if (initialNotification?.notification?.data) {
      const data = initialNotification.notification.data;
      if (data.type === 'incoming_call' && onOpenCall) {
        const callId = (data.callId as string) || initialNotification.notification.id;
        if (callId) {
          await notifee.cancelNotification(callId);
        }
        onOpenCall(data);
        return;
      }
      if (data.chatId) {
        onOpenChat(data.chatId as string);
      }
    }
  } catch (err) {
    console.warn('[NotifeeService] Error checking initial notification:', err);
  }
}
