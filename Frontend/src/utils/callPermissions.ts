import { Alert, Linking, PermissionsAndroid, Platform } from 'react-native';
import { askOnce } from './askOnce';

/**
 * Checks and requests microphone and camera permissions required for calling on Android.
 * @param showAlertOnDenial If true, displays an alert explaining why permission is required when user denies.
 * @param isVideoCall If true, requests both camera and microphone permissions.
 * @returns Promise<boolean> - true if required permissions are granted, false otherwise.
 */
export async function requestCallPermissions(
  showAlertOnDenial: boolean = true,
  isVideoCall: boolean = false
): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }

  try {
    const permissionsToRequest: (typeof PermissionsAndroid.PERMISSIONS[keyof typeof PermissionsAndroid.PERMISSIONS])[] = [
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    ];

    if (isVideoCall) {
      permissionsToRequest.push(PermissionsAndroid.PERMISSIONS.CAMERA);
    }

    // Only what is still missing is requested, so a granted permission never shows a dialog.
    const granted = await Promise.all(permissionsToRequest.map((p) => PermissionsAndroid.check(p)));
    const missing = permissionsToRequest.filter((_, i) => !granted[i]);
    const statuses: Record<string, string> = {};
    permissionsToRequest.forEach((p, i) => {
      if (granted[i]) statuses[p] = PermissionsAndroid.RESULTS.GRANTED;
    });
    if (missing.length > 0) {
      Object.assign(statuses, await PermissionsAndroid.requestMultiple(missing));
    }

    const audioGranted = statuses[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] === PermissionsAndroid.RESULTS.GRANTED;
    const cameraGranted = !isVideoCall || statuses[PermissionsAndroid.PERMISSIONS.CAMERA] === PermissionsAndroid.RESULTS.GRANTED;

    // Bluetooth ("Nearby devices", Android 12+) is optional, for headsets: asked once per install,
    // never again after the user answers.
    if (audioGranted && Platform.Version >= 31 && PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT) {
      try {
        const hasBt = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
        if (!hasBt) {
          await askOnce('bluetooth_connect', async () =>
            (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT)) ===
            PermissionsAndroid.RESULTS.GRANTED
          );
        }
      } catch {
        // Non-fatal, bluetooth is optional
      }
    }

    const allGranted = audioGranted && cameraGranted;

    if (!allGranted && showAlertOnDenial) {
      const missingLabel = !audioGranted && !cameraGranted
        ? 'Microphone and Camera'
        : !audioGranted
        ? 'Microphone'
        : 'Camera';

      Alert.alert(
        `${missingLabel} Permission Required`,
        `ChatApp requires ${missingLabel.toLowerCase()} access to proceed with this call. Please enable permissions in device settings.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: () => Linking.openSettings().catch(() => {}) },
        ]
      );
    }

    return allGranted;
  } catch (error) {
    console.warn('[callPermissions] Error requesting call permissions:', error);
    return false;
  }
}

