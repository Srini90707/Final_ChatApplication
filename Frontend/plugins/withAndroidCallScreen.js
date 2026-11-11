const { withAndroidManifest } = require('@expo/config-plugins');

/**
 * Expo config plugin to ensure MainActivity has showWhenLocked and turnScreenOn
 * flags enabled for full-screen incoming call notifications on Android.
 */
const withAndroidCallScreen = (config) => {
  return withAndroidManifest(config, (config) => {
    if (!config.modResults.manifest.$) {
      config.modResults.manifest.$ = {};
    }
    if (!config.modResults.manifest.$['xmlns:tools']) {
      config.modResults.manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    }
    const mainApplication = config.modResults.manifest.application?.[0];
    const mainActivity = mainApplication?.activity?.find(
      (a) => a.$?.['android:name'] === '.MainActivity'
    );
    if (mainActivity && mainActivity.$) {
      mainActivity.$['android:showWhenLocked'] = 'true';
      mainActivity.$['android:turnScreenOn'] = 'true';
    }

    // Fix Android manifest merger conflict between expo-notifications and @react-native-firebase/messaging
    const metaDataList = mainApplication?.['meta-data'] || [];
    metaDataList.forEach((meta) => {
      const name = meta.$?.['android:name'];
      if (
        name === 'com.google.firebase.messaging.default_notification_color' ||
        name === 'com.google.firebase.messaging.default_notification_icon'
      ) {
        meta.$['tools:replace'] = 'android:resource';
      }
    });

    return config;
  });
};

module.exports = withAndroidCallScreen;
