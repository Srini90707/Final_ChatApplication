import notifee, { AndroidImportance, EventType } from './notifeeWrapper';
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
import {
  displayChatMessageNotification,
  ensureMessagesChannel,
  MESSAGES_CHANNEL_ID,
} from './chatNotifications';
import {
  cancelIncomingCallNotification,
  displayIncomingCallNotification,
  parseIncomingCallPush,
} from './callNotifications';

export { ensureMessagesChannel } from './chatNotifications';

/**
 * Headless FCM Background Message Handler.
 * Woken up by Android OS when a high-priority data-only message arrives
 * while the app is backgrounded or completely closed.
 */
setBackgroundMessageHandler(getMessaging(), async (remoteMessage: RemoteMessage) => {
  const data = remoteMessage?.data;
  if (!data) return;

  const type = data.type as string;

  // 1. INCOMING CALL: ringing full-screen notification with the looping ringtone
  if (type === 'incoming_call') {
    const call = parseIncomingCallPush(data);
    if (!call) return; // invalid or stale (e.g. delivered late after the device was offline)
    await displayIncomingCallNotification(call);
    return;
  }

  // 2. CALL CANCELLED / TIMEOUT NOTIFICATION
  if (type === 'call_cancelled') {
    await cancelIncomingCallNotification(data.callId as string);
    return;
  }

  // 3. CHAT MESSAGE: decrypted on device, stacked per chat, with inline reply
  if (type === 'chat_message') {
    await displayChatMessageNotification(data, remoteMessage.messageId);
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
        // Stop the ringing immediately, then tell the server (which notifies the caller).
        await cancelIncomingCallNotification(callId);
        await declineCallOnServer(callId, 'DECLINED');
      }
      return;
    }

    // Accept / open: the app is being launched by the action itself (launchActivity) and picks
    // the call up from getInitialNotification or onForegroundEvent; stop the ringing here.
    if (actionId === 'accept-call' || actionId === 'open-call') {
      await cancelIncomingCallNotification(callId);
      return;
    }
    return;
  }

  // The in-app ringtone notification is not a chat (see callNotifications.startInAppDeviceRingtone).
  if (notificationData?.type === 'in_app_ringing') return;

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
