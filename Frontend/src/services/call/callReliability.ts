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

export interface ReliableCallsQuestion {
  title: string;
  message: string;
  confirm: string;
  icon: 'notifications-outline' | 'rocket-outline';
}

type Presenter = (question: ReliableCallsQuestion) => Promise<boolean>;

/** The themed dialog (ReliableCallsPrompt) registers itself here while it is mounted. */
let presenter: Presenter | null = null;

export function setReliableCallsPresenter(next: Presenter | null): void {
  presenter = next;
}

const ask = (question: ReliableCallsQuestion) => {
  if (presenter) return presenter(question);
  // No themed dialog mounted: fall back to the system alert.
  return new Promise<boolean>((resolve) => {
    Alert.alert(
      question.title,
      question.message,
      [
        { text: 'Not now', style: 'cancel', onPress: () => resolve(false) },
        { text: question.confirm, onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
};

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
      const ok = await ask({
        title: 'Never miss a call',
        message:
          'Let the app run without battery restrictions, so incoming calls ring even when it is closed.',
        confirm: 'Allow',
        icon: 'notifications-outline',
      });
      if (ok) await notifee.openBatteryOptimizationSettings().catch(() => {});
    }

    if (hasOemSettings) {
      const ok = await ask({
        title: 'Allow auto-start',
        message:
          'Your phone can stop apps from starting in the background. Turn on auto-start for this app, so calls always ring.',
        confirm: 'Open settings',
        icon: 'rocket-outline',
      });
      if (ok) await notifee.openPowerManagerSettings().catch(() => {});
    }
  } catch (err) {
    console.warn('[CallReliability] Could not check background restrictions:', err);
  } finally {
    inFlight = false;
  }
}
