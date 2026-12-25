import notifee, { AndroidImportance, EventType } from './notifeeWrapper';
import {
  getMessaging,
  onMessage,
  type RemoteMessage,
} from './firebaseMessagingWrapper';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { askOnce } from '@/utils/askOnce';
import { isChatActive } from './activeChatTracker';
import { chatMuteApi } from '@/services/chat/chatMuteApi';
import {
  displayChatMessageNotification,
  ensureMeetSafeChannels,
  ensureMessagesChannel,
} from './chatNotifications';
import {
  declineCallOnServer,
  markChatAsReadOnServer,
  sendReplyToServer,
} from './backgroundReply';
import {
  cancelIncomingCallNotification,
  displayIncomingCallNotification,
  emitCallPush,
  parseIncomingCallPush,
} from './callNotifications';

/** Call data handed to the app when the user opens / accepts a call from its notification. */
export type CallLaunchData = Record<string, unknown> & { autoAnswer?: boolean };

let isForegroundConfigured = false;
let navigationCallback: ((chatId: string) => void) | null = null;
let callLaunchCallback: ((callData: CallLaunchData) => void) | null = null;
/** Call notifications already acted on, so a warm-start re-check never opens a call twice. */
const handledCallNotificationIds = new Set<string>();

function markCallHandled(callId: string | undefined): boolean {
  if (!callId) return true;
  if (handledCallNotificationIds.has(callId)) return false;
  handledCallNotificationIds.add(callId);
  setTimeout(() => handledCallNotificationIds.delete(callId), 5 * 60 * 1000);
  return true;
}

export const setNotificationNavigationHandler = (handler: (chatId: string) => void) => {
  navigationCallback = handler;
};

export const setNotificationCallHandler = (handler: (callData: CallLaunchData) => void) => {
  callLaunchCallback = handler;
};

/**
 * Request notification permissions on Android 13+ and iOS.
 * Safe to call at login or when reaching the main screen.
 */
export async function requestNotificationPermission(): Promise<boolean> {
  try {
    if (Platform.OS !== 'android') {
      // iOS shows its prompt only once by itself and reports the current status afterwards.
      const settings = await notifee.requestPermission();
      return settings.authorizationStatus >= 1;
    }
    {
      // Below Android 13 notifications need no runtime permission.
      if (Number(Platform.Version) < 33) return true;
      if (await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)) return true;
    }
    // Not granted: the system prompt is shown once per install (shared with the push registration
    // prompt, so the two never ask at the same time), not again at every launch.
    return await askOnce('notifications', async () => {
      const settings = await notifee.requestPermission();
      return settings.authorizationStatus >= 1;
    });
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
  onOpenCall?: (callData: CallLaunchData) => void
): () => void {
  if (onNavigateToChat) {
    navigationCallback = onNavigateToChat;
  }
  if (onOpenCall) {
    callLaunchCallback = onOpenCall;
  }
  ensureMeetSafeChannels().catch((err) => {
    console.warn('[NotifeeService] Failed to create Meet Safe channels:', err);
  });

  if (isForegroundConfigured) {
    return () => { };
  }
  isForegroundConfigured = true;

  // 1. Listen for foreground FCM data-only messages
  const unsubscribeMessaging = onMessage(getMessaging(), async (remoteMessage: RemoteMessage) => {
    const data = remoteMessage?.data;
    if (!data) return;

    // Incoming call while the app is open: ring in-app (useVoiceCall). This covers the case where
    // the WebSocket is not connected; when it is, the CALL_OFFER for the same call is de-duplicated.
    if (data.type === 'incoming_call') {
      const call = parseIncomingCallPush(data);
      if (!call) return;
      if (AppState.currentState === 'active') {
        emitCallPush({ kind: 'incoming', call });
      } else {
        await displayIncomingCallNotification(call);
      }
      return;
    }

    if (data.type === 'call_cancelled') {
      const callId = data.callId as string;
      if (callId) {
        await cancelIncomingCallNotification(callId);
        emitCallPush({ kind: 'cancelled', callId });
      }
      return;
    }

    if (data.type !== 'chat_message') {
      return;
    }

    const chatId = (data.chatId as string) || (data.senderId as string);
    if (!chatId) return;

    // Suppress notification if user is actively in this conversation or if chat is muted.
    // chatId is the sender's number for direct chats and the group id for groups, which is
    // exactly the id each kind of chat is muted under. Wait for the persisted mute list first,
    // so a push right after start-up is not shown for a muted chat.
    await chatMuteApi.ready();
    if (isChatActive(chatId) || chatMuteApi.isChatMutedLocally(chatId)) {
      return;
    }

    await displayChatMessageNotification(data, remoteMessage.messageId);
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
          await cancelIncomingCallNotification(callId);
          emitCallPush({ kind: 'cancelled', callId });
          await declineCallOnServer(callId, 'DECLINED');
        }
        return;
      }

      if (type === EventType.PRESS || type === EventType.ACTION_PRESS) {
        await cancelIncomingCallNotification(callId);
        if (callLaunchCallback && markCallHandled(callId)) {
          callLaunchCallback({ ...nData, autoAnswer: actionId === 'accept-call' });
        }
      }
      return;
    }

    // The in-app ringtone (callNotifications.startInAppDeviceRingtone) is not a chat: tapping it
    // just brings the app, and its call screen, to the front.
    if (nData?.type === 'in_app_ringing') return;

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
  onOpenCall?: (callData: CallLaunchData) => void
): Promise<void> {
  try {
    const initialNotification = await notifee.getInitialNotification();
    if (initialNotification?.notification?.data) {
      const data = initialNotification.notification.data;
      if (data.type === 'incoming_call') {
        const callId = (data.callId as string) || initialNotification.notification.id;
        await cancelIncomingCallNotification(callId);
        if (onOpenCall && markCallHandled(callId)) {
          onOpenCall({ ...data, autoAnswer: initialNotification.pressAction?.id === 'accept-call' });
        }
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
