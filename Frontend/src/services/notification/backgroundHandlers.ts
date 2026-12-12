import notifee, {
  AndroidCategory,
  AndroidImportance,
  AndroidVisibility,
  EventType,
} from './notifeeWrapper';
import {
  getMessaging,
  setBackgroundMessageHandler,
  type RemoteMessage,
} from './firebaseMessagingWrapper';
import {
  declineCallOnServer,
  markChatAsReadOnServer,
  sendReplyToServer,
} from './backgroundReply';

const MESSAGES_CHANNEL_ID = 'messages';
const CALLS_CHANNEL_ID = 'calls';

/**
 * Ensures the high-importance 'messages' notification channel exists on Android.
 */
export async function ensureMessagesChannel(): Promise<string> {
  return await notifee.createChannel({
    id: MESSAGES_CHANNEL_ID,
    name: 'Messages',
    importance: AndroidImportance.HIGH,
    vibration: true,
    sound: 'default',
  });
}

/**
 * Ensures the 'calls' notification channel exists with max importance, sound, and public lockscreen visibility.
 */
export async function ensureCallsChannel(): Promise<string> {
  return await notifee.createChannel({
    id: CALLS_CHANNEL_ID,
    name: 'Incoming Calls',
    importance: AndroidImportance.HIGH,
    vibration: true,
    vibrationPattern: [0, 500, 200, 500],
    sound: 'default',
    visibility: AndroidVisibility.PUBLIC,
  });
}

/**
 * Headless FCM Background Message Handler.
 * Woken up by Android OS when a high-priority data-only message arrives
 * while the app is backgrounded or completely closed.
 */
setBackgroundMessageHandler(getMessaging(), async (remoteMessage: RemoteMessage) => {
  const data = remoteMessage?.data;
  if (!data) return;

  const type = data.type as string;

  // 1. INCOMING CALL NOTIFICATION
  if (type === 'incoming_call') {
    const callId = data.callId as string;
    const startedAtStr = data.startedAt as string;

    // Discard stale call push if older than 45 seconds (handling timezone safely)
    if (startedAtStr) {
      const normalizedIso = startedAtStr.endsWith('Z') || startedAtStr.includes('+')
        ? startedAtStr
        : `${startedAtStr}Z`;
      const startedTime = Date.parse(normalizedIso);
      const diff = Date.now() - startedTime;
      if (!isNaN(startedTime) && diff > 90000 && diff < 86400000) {
        console.log('[Background Call Push] Discarding stale call push, diff ms:', diff);
        return;
      }
    }

    if (!callId) return;

    await ensureCallsChannel();

    const isVideo = (data.callType as string)?.toLowerCase() === 'video';
    const callerName = (data.callerName as string) || (data.callerId as string) || 'Incoming Call';
    const body = isVideo ? 'Incoming video call' : 'Incoming voice call';

    await notifee.displayNotification({
      id: callId,
      title: callerName,
      body,
      data: {
        type: 'incoming_call',
        callId,
        callerId: (data.callerId as string) || '',
        callerName,
        receiverId: (data.receiverId as string) || '',
        callType: isVideo ? 'VIDEO' : 'VOICE',
        channelName: (data.channelName as string) || '',
        agoraAppId: (data.agoraAppId as string) || '',
        agoraToken: (data.agoraToken as string) || '',
        startedAt: startedAtStr || new Date().toISOString(),
      },
      android: {
        channelId: CALLS_CHANNEL_ID,
        category: AndroidCategory.CALL,
        importance: AndroidImportance.HIGH,
        ongoing: true,
        autoCancel: false,
        timeoutAfter: 30000,
        sound: 'default',
        loopSound: true,
        visibility: AndroidVisibility.PUBLIC,
        fullScreenAction: {
          id: 'full-screen-call',
          launchActivity: 'default',
        },
        pressAction: {
          id: 'accept-call',
          launchActivity: 'default',
        },
        actions: [
          {
            title: 'Decline',
            pressAction: {
              id: 'decline-call',
            },
          },
          {
            title: 'Accept',
            pressAction: {
              id: 'accept-call',
              launchActivity: 'default',
            },
          },
        ],
      },
    });
    return;
  }

  // 2. CALL CANCELLED / TIMEOUT NOTIFICATION
  if (type === 'call_cancelled') {
    const callId = data.callId as string;
    if (callId) {
      await notifee.cancelNotification(callId);
    }
    return;
  }

  // 3. CHAT MESSAGE NOTIFICATION WITH INLINE REPLY
  if (type === 'chat_message') {
    const chatId = (data.chatId as string) || (data.senderId as string);
    const messageId = (data.messageId as string) || remoteMessage.messageId || `msg-${Date.now()}`;
    const senderName = (data.senderName as string) || (data.senderId as string) || 'New Message';
    const text = (data.text as string) || 'New message';

    if (!chatId) return;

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
        channelId: MESSAGES_CHANNEL_ID,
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
  }
});

/**
 * Headless Notifee Background Event Handler.
 * Handles user interactions with notification actions (Inline Reply / Mark as read / Decline call)
 * when the app is in the background or killed.
 */
notifee.onBackgroundEvent(async ({ type, detail }) => {
  const notificationData = detail.notification?.data;
  const actionId = detail.pressAction?.id;

  // CALL ACTIONS
  if (notificationData?.type === 'incoming_call' || actionId === 'decline-call' || actionId === 'accept-call') {
    const callId = (notificationData?.callId as string) || detail.notification?.id;

    if (actionId === 'decline-call') {
      if (callId) {
        await declineCallOnServer(callId, 'DECLINED');
        await notifee.cancelNotification(callId);
      }
      return;
    }

    if (actionId === 'accept-call' || detail.pressAction?.id === 'full-screen-call') {
      if (callId) {
        await notifee.cancelNotification(callId);
      }
      return;
    }
  }

  // CHAT ACTIONS
  const chatId = (notificationData?.chatId as string) || detail.notification?.id;
  if (!chatId) return;

  if (type === EventType.ACTION_PRESS) {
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
            channelId: MESSAGES_CHANNEL_ID,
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
