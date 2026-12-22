import { Alert, Platform } from 'react-native';
import { isExpoGo, notifee } from '@/services/notification/notifeeWrapper';
import { storageService } from '@/services/storage/storageService';

/**
 * Incoming calls ring while the app is closed only if Android lets the app wake up for the
 * high-priority call push. Battery optimisation, and on many brands (Xiaomi, Oppo, Vivo, Realme,
 * OnePlus, Huawei, Samsung...) an extra "auto-start" / background restriction, can block that.
 *
 * This asks once per install, after login, and lets the user open the right settings screens.
 */
const PROMPTED_KEY = 'call_reliability_prompted_v1';

let inFlight = false;

const ask = (title: string, message: string, confirm: string) =>
  new Promise<boolean>((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Not now', style: 'cancel', onPress: () => resolve(false) },
        { text: confirm, onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });

export async function promptForReliableCallsOnce(): Promise<void> {
  if (Platform.OS !== 'android' || isExpoGo || inFlight) return;
  inFlight = true;
  try {
    if (await storageService.getItem(PROMPTED_KEY)) return;

    const [batteryOptimized, powerManager] = await Promise.all([
      notifee.isBatteryOptimizationEnabled().catch(() => false),
      notifee.getPowerManagerInfo().catch(() => ({ activity: null })),
    ]);
    const hasOemSettings = Boolean(powerManager?.activity);
    if (!batteryOptimized && !hasOemSettings) {
      await storageService.setItem(PROMPTED_KEY, '1');
      return;
    }

    // Mark first: the user is asked once, whatever they choose.
    await storageService.setItem(PROMPTED_KEY, '1');

    if (batteryOptimized) {
      const ok = await ask(
        'Ring for calls when the app is closed',
        'To ring for incoming calls when the app is closed, allow it to run without battery restrictions.',
        'Allow'
      );
      if (ok) await notifee.openBatteryOptimizationSettings().catch(() => {});
    }

    if (hasOemSettings) {
      const ok = await ask(
        'Allow background start',
        'Your phone may stop the app from starting in the background. Allow auto-start / background activity for this app so calls can ring.',
        'Open settings'
      );
      if (ok) await notifee.openPowerManagerSettings().catch(() => {});
    }
  } catch (err) {
    console.warn('[CallReliability] Could not check background restrictions:', err);
  } finally {
    inFlight = false;
  }
}
