import { Alert, PermissionsAndroid, Platform } from 'react-native';

/**
 * Checks and requests microphone and bluetooth permissions required for audio calling on Android.
 * @param showAlertOnDenial If true, displays an alert explaining why permission is required when user denies.
 * @returns Promise<boolean> - true if microphone permission is granted, false otherwise.
 */
export async function requestCallPermissions(showAlertOnDenial: boolean = true): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }

  try {
    const hasAudio = await PermissionsAndroid.check(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO
    );

    if (hasAudio) {
      return true;
    }

    const status = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      {
        title: 'Microphone Permission',
        message: 'ChatApp requires microphone access so other callers can hear your voice.',
        buttonPositive: 'Allow',
        buttonNegative: 'Deny',
      }
    );

    const recordAudioGranted = status === PermissionsAndroid.RESULTS.GRANTED;

    // Request Bluetooth Connect on Android 12+ (API 31+) if microphone was granted
    if (recordAudioGranted && Platform.Version >= 31 && PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT) {
      try {
        const hasBt = await PermissionsAndroid.check(
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT
        );
        if (!hasBt) {
          await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
        }
      } catch {
        // Non-fatal, bluetooth is optional
      }
    }

    if (!recordAudioGranted && showAlertOnDenial) {
      Alert.alert(
        'Microphone Permission Required',
        'ChatApp requires microphone access so other callers can hear your voice. Please enable microphone permission in device settings.',
        [{ text: 'OK' }]
      );
    }

    return recordAudioGranted;
  } catch (error) {
    console.warn('[callPermissions] Error requesting microphone permissions:', error);
    return false;
  }
}
