import { Platform } from 'react-native';
import { isRunningInExpoGo } from 'expo';
import type * as NotificationsType from 'expo-notifications';
import { USER_ENDPOINTS } from '@/config/api';
import { apiClient } from '@/services/api/apiClient';
import { storageService } from '@/services/storage/storageService';

const PUSH_TOKEN_STORAGE_KEY = 'chat_device_push_token';

// Safely load expo-notifications only outside Expo Go on Android
// In Expo SDK 53+, remote push notifications were removed from Expo Go on Android,
// and importing/initializing expo-notifications throws an uncatchable fatal error.
const isExpoGoAndroid = Platform.OS === 'android' && isRunningInExpoGo();

let Notifications: typeof NotificationsType | null = null;

if (!isExpoGoAndroid) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Notifications = require('expo-notifications');
  } catch (error) {
    console.warn('[NotificationService] expo-notifications is unavailable:', error);
  }
} else {
  console.log(
    '[NotificationService] Running in Expo Go on Android: remote notifications are disabled in Expo Go (SDK 53+). Bypassing expo-notifications.'
  );
}

// Configure foreground notification presentation handler if available
if (Notifications) {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch {
    // Ignored if notifications handler setup is delayed
  }
}

const isValidFcmToken = (token?: string | null): boolean => {
  return Boolean(
    token &&
    typeof token === 'string' &&
    !token.startsWith('fcm_dev_') &&
    token.trim().length > 20
  );
};

const promiseWithTimeout = <T>(promise: Promise<T>, timeoutMs: number, errorMsg: string): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    promise.then((res) => {
      clearTimeout(timer);
      return res;
    }),
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error(errorMsg)), timeoutMs);
    }),
  ]);
};

class NotificationService {
  private registeredToken: string | null = null;
  private registrationPromise: Promise<string | null> | null = null;

  /**
   * Initializes notification channels and requests permissions
   */
  private async setupAndroidChannel(): Promise<void> {
    if (Platform.OS === 'android' && Notifications) {
      try {
        await Notifications.setNotificationChannelAsync('default', {
          name: 'Chat Notifications',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#0284C7',
          sound: 'default',
          enableVibrate: true,
          showBadge: true,
        });
      } catch (e) {
        console.warn('[NotificationService] Failed to create Android notification channel:', e);
      }
    }
  }

  /**
   * Obtains the native FCM device push token and registers it with the backend
   */
  async registerForPushNotificationsAsync(userPhone?: string): Promise<string | null> {
    if (!Notifications) {
      return null;
    }

    // If an existing registration is already in flight, wait for it to complete
    // then sync the provided phone number.
    if (this.registrationPromise) {
      const token = await this.registrationPromise;
      if (userPhone && isValidFcmToken(token)) {
        await this.syncTokenWithBackend(userPhone, token!);
      }
      return token;
    }

    this.registrationPromise = (async () => {
      try {
        await this.setupAndroidChannel();

        // 1. Check cached token - only accept real FCM tokens, discard fake dev tokens
        if (!isValidFcmToken(this.registeredToken)) {
          const cached = await storageService.getItem(PUSH_TOKEN_STORAGE_KEY);
          if (isValidFcmToken(cached)) {
            this.registeredToken = cached;
            console.log('[NotificationService] Loaded valid cached push token');
          } else if (cached) {
            console.log('[NotificationService] Purging outdated dummy token:', cached);
            await storageService.deleteItem(PUSH_TOKEN_STORAGE_KEY).catch(() => {});
            this.registeredToken = null;
          }
        }

        // 2. Request permissions with timeout
        let finalStatus = 'undetermined';
        try {
          const permResult = await promiseWithTimeout(
            Notifications.getPermissionsAsync(),
            2000,
            'getPermissionsAsync timeout'
          );
          finalStatus = permResult.status;

          if (finalStatus !== 'granted') {
            const reqResult = await promiseWithTimeout(
              Notifications.requestPermissionsAsync(),
              3000,
              'requestPermissionsAsync timeout'
            );
            finalStatus = reqResult.status;
          }
        } catch (permErr) {
          console.warn('[NotificationService] Notification permission check timed out or failed:', permErr);
        }

        if (finalStatus !== 'granted') {
          console.warn('[NotificationService] Notification permission not granted');
        }

        // 3. Obtain real native FCM device token (with strict timeout for emulators / missing Play Services)
        let freshToken = '';
        try {
          const deviceData = await promiseWithTimeout(
            Notifications.getDevicePushTokenAsync(),
            2500,
            'Native getDevicePushToken timed out'
          );
          const rawToken = typeof deviceData.data === 'string' ? deviceData.data : JSON.stringify(deviceData.data);
          if (isValidFcmToken(rawToken)) {
            freshToken = rawToken.trim();
            console.log('[NotificationService] Successfully retrieved native device push token');
          }
        } catch (devErr) {
          console.log('[NotificationService] Native getDevicePushToken failed or timed out, trying getExpoPushToken fallback...', devErr);
          try {
            const expoData = await promiseWithTimeout(
              Notifications.getExpoPushTokenAsync({
                projectId: 'c13ec517-5ad7-4cdc-bc45-ba9c4e6cc603',
              }),
              2500,
              'Expo getExpoPushToken timed out'
            );
            if (isValidFcmToken(expoData.data)) {
              freshToken = expoData.data.trim();
              console.log('[NotificationService] Successfully retrieved Expo push token');
            }
          } catch (expoErr) {
            console.warn('[NotificationService] Failed to retrieve push token:', expoErr);
          }
        }

        // 4. Save and sync if valid token was obtained
        if (isValidFcmToken(freshToken)) {
          this.registeredToken = freshToken;
          await storageService.setItem(PUSH_TOKEN_STORAGE_KEY, freshToken);
          console.log('[NotificationService] Real FCM token persisted locally');
        }

        // 5. Sync with backend if phone number provided
        if (userPhone && isValidFcmToken(this.registeredToken)) {
          await this.syncTokenWithBackend(userPhone, this.registeredToken!);
        }

        return this.registeredToken;
      } catch (err) {
        console.warn('[NotificationService] Error in registerForPushNotificationsAsync:', err);
        return this.registeredToken;
      } finally {
        this.registrationPromise = null;
      }
    })();

    return this.registrationPromise;
  }

  /**
   * Syncs the FCM token with the backend database
   */
  async syncTokenWithBackend(phoneNumber: string, token?: string | null): Promise<void> {
    let fcmToken = token || this.registeredToken;
    if (!isValidFcmToken(fcmToken)) {
      const cached = await storageService.getItem(PUSH_TOKEN_STORAGE_KEY);
      if (isValidFcmToken(cached)) {
        fcmToken = cached;
        this.registeredToken = cached;
      }
    }

    if (!isValidFcmToken(fcmToken) || !phoneNumber) {
      console.log('[NotificationService] Skipped sync: valid token or phoneNumber missing');
      return;
    }

    try {
      console.log(`[NotificationService] Registering token with backend for user: ${phoneNumber}...`);
      await apiClient.post(
        USER_ENDPOINTS.UPDATE_FCM_TOKEN,
        {
          number: phoneNumber.trim(),
          fcmToken: fcmToken!.trim(),
        },
        { requiresAuth: false }
      );
      console.log(`[NotificationService] FCM token successfully saved in database for ${phoneNumber}!`);
    } catch (err) {
      console.warn('[NotificationService] Failed to sync FCM token with backend:', err);
    }
  }

  getRegisteredToken(): string | null {
    return isValidFcmToken(this.registeredToken) ? this.registeredToken : null;
  }

  /**
   * Asynchronously retrieves the cached or active push token, fetching one if needed
   */
  async getOrFetchToken(userPhone?: string): Promise<string | null> {
    if (isValidFcmToken(this.registeredToken)) {
      return this.registeredToken;
    }

    const cached = await storageService.getItem(PUSH_TOKEN_STORAGE_KEY);
    if (isValidFcmToken(cached)) {
      this.registeredToken = cached;
      if (userPhone) {
        this.syncTokenWithBackend(userPhone, cached!);
      }
      return cached;
    }

    try {
      return await promiseWithTimeout(
        this.registerForPushNotificationsAsync(userPhone),
        3000,
        'getOrFetchToken registration timed out'
      );
    } catch {
      return null;
    }
  }

  /**
   * Triggers an instant high-priority push notification containing the OTP verification code.
   */
  async presentOtpNotification(otp: string): Promise<void> {
    if (!Notifications) {
      console.log(`[NotificationService] OTP received in Expo Go: ${otp}`);
      return;
    }
    try {
      await this.setupAndroidChannel();

      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Verification Code',
          body: `Your verification code is: ${otp}. Do not share this code with anyone.`,
          data: { type: 'otp', otp },
          sound: 'default',
          priority: Notifications.AndroidNotificationPriority.HIGH,
        },
        trigger: null,
      });

      console.log(`[NotificationService] Push notification presented with OTP: ${otp}`);
    } catch (err) {
      console.warn('[NotificationService] Error presenting OTP notification:', err);
    }
  }

  /**
   * Triggers a local chat message notification when a message arrives
   */
  async presentChatMessageNotification(
    senderName: string,
    messageText: string,
    data: Record<string, unknown> = {}
  ): Promise<void> {
    if (!Notifications) {
      return;
    }
    try {
      await this.setupAndroidChannel();

      await Notifications.scheduleNotificationAsync({
        content: {
          title: senderName || 'New Message',
          body: messageText || 'You received a new message',
          data: { type: 'chat', ...data },
          sound: 'default',
          priority: Notifications.AndroidNotificationPriority.HIGH,
        },
        trigger: null,
      });
    } catch (err) {
      console.warn('[NotificationService] Error presenting chat notification:', err);
    }
  }

  /**
   * Listen for user tapping the OTP push notification
   */
  addNotificationResponseListener(callback: (otp: string) => void): (() => void) | undefined {
    if (!Notifications) {
      return undefined;
    }
    try {
      const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
        const otp = response.notification.request.content.data?.otp;
        if (otp && typeof otp === 'string') {
          callback(otp);
        }
      });

      return () => {
        subscription.remove();
      };
    } catch {
      return undefined;
    }
  }

  /**
   * Listen for incoming voice call push notifications (both when received in foreground and when tapped)
   */
  addCallNotificationListener(
    callback: (callData: {
      callId?: string;
      callerId: string;
      callerName?: string;
      receiverId: string;
      channelName: string;
      agoraAppId: string;
      agoraToken: string;
      callType?: 'VOICE' | 'VIDEO';
    }) => void
  ): (() => void) | undefined {
    if (!Notifications) {
      return undefined;
    }

    const handleCallData = (data: Record<string, unknown> | undefined) => {
      if (!data) return;
      const type = data.type as string | undefined;
      if (
        type === 'VOICE_CALL' ||
        type === 'VIDEO_CALL' ||
        type === 'CALL_OFFER' ||
        type === 'call' ||
        type === 'incoming_call' ||
        type === 'INCOMING_CALL'
      ) {
        const callId = (data.callId as string) || '';
        const callerId = (data.callerId as string) || '';
        const receiverId = (data.receiverId as string) || '';
        const channelName = (data.channelName as string) || '';
        const agoraAppId = (data.agoraAppId as string) || '';
        const agoraToken = (data.agoraToken as string) || '';
        const callerName = (data.callerName as string) || callerId;
        const callType = (data.callType as 'VOICE' | 'VIDEO') || (type === 'VIDEO_CALL' ? 'VIDEO' : 'VOICE');

        if (callId || channelName) {
          callback({
            callId,
            callerId,
            callerName,
            receiverId,
            channelName,
            agoraAppId,
            agoraToken,
            callType,
          });
        }
      }
    };

    try {
      // 1. Trigger when incoming call push notification is received (foreground / background)
      const receivedSub = Notifications.addNotificationReceivedListener((notification) => {
        handleCallData(notification.request.content.data);
      });

      // 2. Trigger when user taps the incoming call notification
      const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
        handleCallData(response.notification.request.content.data);
      });

      // 3. Trigger if app was opened directly from an incoming call notification
      Notifications.getLastNotificationResponseAsync().then((lastResponse) => {
        if (lastResponse) {
          handleCallData(lastResponse.notification.request.content.data);
        }
      });

      return () => {
        receivedSub.remove();
        responseSub.remove();
      };
    } catch {
      return undefined;
    }
  }
}

export const notificationService = new NotificationService();
