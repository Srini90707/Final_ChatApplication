import { Alert, PermissionsAndroid, Platform } from 'react-native';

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

    const statuses = await PermissionsAndroid.requestMultiple(permissionsToRequest);

    const audioGranted = statuses[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] === PermissionsAndroid.RESULTS.GRANTED;
    const cameraGranted = !isVideoCall || statuses[PermissionsAndroid.PERMISSIONS.CAMERA] === PermissionsAndroid.RESULTS.GRANTED;

    // Request Bluetooth Connect on Android 12+ (API 31+) if microphone was granted
    if (audioGranted && Platform.Version >= 31 && PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT) {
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

    const allGranted = audioGranted && cameraGranted;

    if (!allGranted && showAlertOnDenial) {
      const missing = !audioGranted && !cameraGranted
        ? 'Microphone and Camera'
        : !audioGranted
        ? 'Microphone'
        : 'Camera';

      Alert.alert(
        `${missing} Permission Required`,
        `ChatApp requires ${missing.toLowerCase()} access to proceed with this call. Please enable permissions in device settings.`,
        [{ text: 'OK' }]
      );
    }

    return allGranted;
  } catch (error) {
    console.warn('[callPermissions] Error requesting call permissions:', error);
    return false;
  }
}

