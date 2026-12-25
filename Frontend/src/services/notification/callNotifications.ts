import { Platform } from 'react-native';
import { AndroidCategory, AndroidImportance, AndroidVisibility, isExpoGo, notifee } from './notifeeWrapper';

/**
 * Incoming-call notifications (Android), shared by the headless FCM handler (app in background
 * or killed) and the foreground FCM listener.
 *
 * Android notification channels cannot change their sound after creation. The previous "calls"
 * channel used the short default notification sound, so incoming calls never rang like a phone.
 * Calls now use a new channel with the bundled ringtone (res/raw/call_ringtone, packaged by the
 * expo-notifications config plugin) and the notification loops it until answered, declined or
 * cancelled. The old "calls" channel (short default sound) now only carries missed calls.
 *
 * v3: calls ring with the phone's own ringtone (the one chosen in the phone's sound settings),
 * like a normal phone call, instead of the app's bundled tone. A channel's sound cannot change
 * after creation, so this is a new channel and the v2 one is removed.
 */
export const INCOMING_CALL_CHANNEL_ID = 'incoming_calls_v3';
/** Earlier incoming-call channels, deleted so only one "Incoming calls" entry shows in settings. */
const OLD_INCOMING_CALL_CHANNEL_IDS = ['incoming_calls_v2'];
/** Kept as "calls": the backend's missed-call notifications target this id. */
export const MISSED_CALL_CHANNEL_ID = 'calls';
/**
 * The phone's default ringtone (Settings.System.DEFAULT_RINGTONE_URI). Notifee passes any value
 * containing "://" straight to Android as the sound URI; Android resolves it to whatever ringtone
 * the user picked, follows later changes to it, and respects silent / vibrate mode.
 */
export const DEVICE_RINGTONE_URI = 'content://settings/system/ringtone';

/**
 * How long the notification keeps ringing. Slightly longer than the server's ring window
 * (CallTimeoutScheduler: 32 s + up to 5 s), whose call_cancelled push normally dismisses it first.
 */
const RING_TIMEOUT_MS = 40_000;

/**
 * Pushes older than this are not shown at all (delivered late after the device was offline).
 * Matches the push TTL (45 s) so a phone clock running slightly fast does not drop real calls.
 */
const STALE_CALL_PUSH_MS = 45_000;

let channelsReady: Promise<void> | null = null;

/** Creates the call channels once per process (idempotent on the Android side as well). */
export function ensureCallChannels(): Promise<void> {
  if (!channelsReady) {
    channelsReady = (async () => {
      await notifee.createChannel({
        id: INCOMING_CALL_CHANNEL_ID,
        name: 'Incoming calls',
        description: 'Rings for incoming voice and video calls',
        importance: AndroidImportance.HIGH,
        visibility: AndroidVisibility.PUBLIC,
        sound: DEVICE_RINGTONE_URI,
        vibration: true,
        vibrationPattern: [1000, 1000, 1000, 1000],
      });
      for (const oldId of OLD_INCOMING_CALL_CHANNEL_IDS) {
        await notifee.deleteChannel(oldId).catch(() => {});
      }
      await notifee.createChannel({
        id: MISSED_CALL_CHANNEL_ID,
        name: 'Missed calls', // renames the existing channel; its sound stays the default one
        importance: AndroidImportance.HIGH,
        sound: 'default',
        vibration: true,
      });
    })().catch((err) => {
      channelsReady = null; // retry next time
      throw err;
    });
  }
  return channelsReady;
}

/** Incoming-call push / notification payload (all values are strings, as in FCM data). */
export interface IncomingCallData {
  callId: string;
  callerId: string;
  callerName: string;
  receiverId: string;
  callType: 'VOICE' | 'VIDEO';
  channelName: string;
  agoraAppId: string;
  agoraToken: string;
  startedAt: string;
}

/** Parses FCM data of an `incoming_call` push. Returns null when it is invalid or stale. */
export function parseIncomingCallPush(data: Record<string, unknown> | undefined): IncomingCallData | null {
  if (!data || data.type !== 'incoming_call') return null;
  const callId = String(data.callId || '');
  if (!callId) return null;

  const startedAt = String(data.startedAt || '');
  if (startedAt) {
    // Server sends an ISO instant; tolerate a missing zone suffix by treating it as UTC.
    const iso = /[zZ]|[+-]\d{2}:?\d{2}$/.test(startedAt) ? startedAt : `${startedAt}Z`;
    const started = Date.parse(iso);
    const age = Date.now() - started;
    // Ignore clock-skewed values (negative or absurd) rather than dropping a real call.
    if (!Number.isNaN(started) && age > STALE_CALL_PUSH_MS && age < 24 * 60 * 60 * 1000) {
      return null;
    }
  }

  const callerId = String(data.callerId || '');
  return {
    callId,
    callerId,
    callerName: String(data.callerName || callerId || 'Unknown caller'),
    receiverId: String(data.receiverId || ''),
    callType: String(data.callType || '').toUpperCase() === 'VIDEO' ? 'VIDEO' : 'VOICE',
    channelName: String(data.channelName || ''),
    agoraAppId: String(data.agoraAppId || ''),
    agoraToken: String(data.agoraToken || ''),
    startedAt: startedAt || new Date().toISOString(),
  };
}

/**
 * Shows the ringing incoming-call notification: full-screen on the lock screen, looping
 * ringtone, Accept / Decline buttons.
 */
export async function displayIncomingCallNotification(call: IncomingCallData): Promise<void> {
  await ensureCallChannels();
  const isVideo = call.callType === 'VIDEO';

  await notifee.displayNotification({
    id: call.callId,
    title: call.callerName,
    body: isVideo ? 'Incoming video call' : 'Incoming voice call',
    data: { type: 'incoming_call', ...call },
    android: {
      channelId: INCOMING_CALL_CHANNEL_ID,
      category: AndroidCategory.CALL,
      importance: AndroidImportance.HIGH,
      visibility: AndroidVisibility.PUBLIC,
      // Android 7 and older have no channels and use this; newer versions use the channel's sound.
      sound: DEVICE_RINGTONE_URI,
      loopSound: true, // ring continuously, like a phone call
      ongoing: true,
      autoCancel: false,
      timeoutAfter: RING_TIMEOUT_MS,
      // Opens the full incoming-call screen over the lock screen / when the screen is off.
      fullScreenAction: { id: 'open-call', launchActivity: 'default' },
      pressAction: { id: 'open-call', launchActivity: 'default' },
      actions: [
        { title: 'Decline', pressAction: { id: 'decline-call' } },
        { title: 'Accept', pressAction: { id: 'accept-call', launchActivity: 'default' } },
      ],
    },
  });
}

/*
 * Phone ringtone while the app is open.
 *
 * The app's own audio player cannot read the phone's ringtone on many phones (Xiaomi/MIUI among
 * them), so it fell back to the bundled tone and the phone's ringtone only played when the app was
 * closed, through the call notification. While the app is open, the same Android notification
 * sound path plays it: a quiet notification (no pop-up banner; the call screen is already showing)
 * whose channel sound is the phone's ringtone, looping until it is removed.
 */
export const IN_APP_RINGING_CHANNEL_ID = 'in_app_ringing_v1';

let inAppRingingChannelReady: Promise<void> | null = null;

function ensureInAppRingingChannel(): Promise<void> {
  if (!inAppRingingChannelReady) {
    inAppRingingChannelReady = notifee
      .createChannel({
        id: IN_APP_RINGING_CHANNEL_ID,
        name: 'Ringtone while the app is open',
        description: 'Plays your phone ringtone for incoming calls while the app is open',
        // DEFAULT makes sound without a pop-up banner over the in-app call screen.
        importance: AndroidImportance.DEFAULT,
        visibility: AndroidVisibility.PUBLIC,
        sound: DEVICE_RINGTONE_URI,
        vibration: false, // the app vibrates itself while ringing
      })
      .then(() => undefined)
      .catch((err) => {
        inAppRingingChannelReady = null; // retry next time
        throw err;
      });
  }
  return inAppRingingChannelReady;
}

/** Notification id of the in-app ringing for a call. */
export function inAppRingingId(callId: string): string {
  return `ringing-${callId}`;
}

/**
 * Starts ringing with the phone's ringtone while the app is open. Resolves false when that is not
 * possible (not Android, notifications turned off for the app or this channel): the caller then
 * plays the bundled ringtone instead.
 */
export async function startInAppDeviceRingtone(call: {
  callId: string;
  callerName: string;
  isVideo: boolean;
}): Promise<boolean> {
  if (Platform.OS !== 'android' || isExpoGo) return false;
  const settings = await notifee.getNotificationSettings();
  if (settings.authorizationStatus !== 1) return false;
  await ensureInAppRingingChannel();
  if (await notifee.isChannelBlocked(IN_APP_RINGING_CHANNEL_ID)) return false;

  await notifee.displayNotification({
    id: inAppRingingId(call.callId),
    title: call.callerName,
    body: call.isVideo ? 'Incoming video call' : 'Incoming voice call',
    // Not "incoming_call": tapping it only opens the app, where the call screen is showing.
    data: { type: 'in_app_ringing', callId: call.callId },
    android: {
      channelId: IN_APP_RINGING_CHANNEL_ID,
      category: AndroidCategory.CALL,
      importance: AndroidImportance.DEFAULT,
      sound: DEVICE_RINGTONE_URI, // Android 7 and older (no channels)
      loopSound: true, // ring until removed, like a phone call
      ongoing: true,
      autoCancel: false,
      timeoutAfter: RING_TIMEOUT_MS, // never rings on if the app is killed meanwhile
      pressAction: { id: 'default', launchActivity: 'default' },
    },
  });
  return true;
}

export async function stopInAppDeviceRingtone(callId: string | undefined): Promise<void> {
  if (!callId) return;
  await notifee.cancelNotification(inAppRingingId(callId)).catch(() => {});
}

export async function cancelIncomingCallNotification(callId: string | undefined): Promise<void> {
  if (!callId) return;
  await notifee.cancelNotification(callId).catch(() => {});
}

/* In-app delivery of call pushes that arrive while the app is open. */

export type CallPushEvent =
  | { kind: 'incoming'; call: IncomingCallData }
  | { kind: 'cancelled'; callId: string };

const callPushListeners = new Set<(event: CallPushEvent) => void>();

export function onCallPush(listener: (event: CallPushEvent) => void): () => void {
  callPushListeners.add(listener);
  return () => {
    callPushListeners.delete(listener);
  };
}

export function emitCallPush(event: CallPushEvent): void {
  callPushListeners.forEach((listener) => {
    try {
      listener(event);
    } catch {}
  });
}
