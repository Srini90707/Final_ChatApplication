/**
 * Meet Safe background location.
 *
 * While a Meet Safe session runs, the person meeting someone keeps sharing their position with
 * their trusted friend even with the phone locked or the app in the background. On Android this runs
 * as a foreground service (a persistent "Meet Safe is on" notification, required by the OS); on
 * iOS it uses the location background mode and shows the blue location indicator.
 *
 * The task is defined at module load (imported first thing from index.js): when the OS wakes the
 * app in the background no React component is mounted, so the definition must already exist.
 * Docs: https://docs.expo.dev/versions/v58.0.0/sdk/location/ and .../sdk/task-manager/
 */
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { meetSafeApi } from '@/services/meetsafe/meetSafeApi';
import { storageService } from '@/services/storage/storageService';

export const MEETSAFE_LOCATION_TASK = 'meetsafe-background-location';

/** Session being tracked; read by the task, which has no access to React state. */
const TRACKED_SESSION_KEY = 'meetsafe_tracked_session_id';

/** The server gets at most one position per this interval (the OS may deliver more often). */
const MIN_SEND_INTERVAL_MS = 15_000;

let lastSentAt = 0;
let sending = false;

type LocationTaskData = { locations?: Location.LocationObject[] };

function statusOf(err: unknown): number | undefined {
  const e = err as { statusCode?: number; status?: number } | null;
  return e?.statusCode ?? e?.status;
}

if (!TaskManager.isTaskDefined(MEETSAFE_LOCATION_TASK)) {
  TaskManager.defineTask<LocationTaskData>(MEETSAFE_LOCATION_TASK, async ({ data, error }) => {
    if (error || !data?.locations?.length) return;

    const sessionId = await storageService.getItem(TRACKED_SESSION_KEY);
    if (!sessionId) {
      // Session ended while the app was not running: nothing left to share.
      await stopMeetSafeTracking();
      return;
    }

    const now = Date.now();
    if (sending || now - lastSentAt < MIN_SEND_INTERVAL_MS) return;

    const latest = data.locations[data.locations.length - 1];
    sending = true;
    try {
      await meetSafeApi.updateLocation(sessionId, {
        latitude: latest.coords.latitude,
        longitude: latest.coords.longitude,
        accuracy: latest.coords.accuracy ?? undefined,
      });
      lastSentAt = now;
    } catch (err) {
      // 409: session already ended; 403 / 400: not ours or gone. Stop instead of retrying forever.
      const status = statusOf(err);
      if (status === 409 || status === 403 || status === 400 || status === 404) {
        await stopMeetSafeTracking();
      }
      // Anything else (offline, timeout): keep going, the next position will retry.
    } finally {
      sending = false;
    }
  });
}

/** True when background updates are running for this session. */
export async function isTrackingInBackground(sessionId: string): Promise<boolean> {
  try {
    const [started, tracked] = await Promise.all([
      Location.hasStartedLocationUpdatesAsync(MEETSAFE_LOCATION_TASK),
      storageService.getItem(TRACKED_SESSION_KEY),
    ]);
    return started && tracked === sessionId;
  } catch {
    return false;
  }
}

/** Whether "Allow all the time" / "Always" is already granted, and whether we may still ask. */
export async function getBackgroundLocationAccess(): Promise<{ granted: boolean; canAsk: boolean }> {
  try {
    const fg = await Location.getForegroundPermissionsAsync();
    if (!fg.granted) return { granted: false, canAsk: fg.canAskAgain };
    const bg = await Location.getBackgroundPermissionsAsync();
    return { granted: bg.granted, canAsk: bg.canAskAgain };
  } catch {
    // Expo Go on Android, web: no background location available.
    return { granted: false, canAsk: false };
  }
}

/**
 * Starts background sharing for a session. Asks for permission only when `requestPermission` is
 * true (from a user action, after explaining why). Returns false if only foreground sharing is
 * possible, in which case the caller keeps its in-app location pings.
 */
export async function startMeetSafeTracking(
  sessionId: string,
  { requestPermission }: { requestPermission: boolean }
): Promise<boolean> {
  try {
    let fg = await Location.getForegroundPermissionsAsync();
    if (!fg.granted && requestPermission && fg.canAskAgain) {
      fg = await Location.requestForegroundPermissionsAsync();
    }
    if (!fg.granted) return false;

    let bg = await Location.getBackgroundPermissionsAsync();
    if (!bg.granted && requestPermission && bg.canAskAgain) {
      // Must come after foreground. On Android 11+ this opens the app's location settings page.
      bg = await Location.requestBackgroundPermissionsAsync();
    }
    if (!bg.granted) return false;

    await storageService.setItem(TRACKED_SESSION_KEY, sessionId);
    if (await Location.hasStartedLocationUpdatesAsync(MEETSAFE_LOCATION_TASK)) {
      return true; // already running; it reads the session id from storage on every update
    }

    lastSentAt = 0;
    await Location.startLocationUpdatesAsync(MEETSAFE_LOCATION_TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 20_000,
      distanceInterval: 20,
      deferredUpdatesInterval: 20_000,
      pausesUpdatesAutomatically: false,
      showsBackgroundLocationIndicator: true,
      activityType: Location.ActivityType.Other,
      foregroundService: {
        notificationTitle: 'Meet Safe is on',
        notificationBody: 'Sharing your location with your trusted friend until you check in.',
        notificationColor: '#14B8A6',
        killServiceOnDestroy: false,
      },
    });
    return true;
  } catch (err) {
    console.warn('[MeetSafe] Background location unavailable:', err);
    return false;
  }
}

/** Stops background sharing (session over, logged out). Safe to call at any time. */
export async function stopMeetSafeTracking(): Promise<void> {
  try {
    await storageService.deleteItem(TRACKED_SESSION_KEY);
  } catch {}
  try {
    if (await Location.hasStartedLocationUpdatesAsync(MEETSAFE_LOCATION_TASK)) {
      await Location.stopLocationUpdatesAsync(MEETSAFE_LOCATION_TASK);
    }
  } catch {}
}
