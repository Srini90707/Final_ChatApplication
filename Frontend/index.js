// Must stay the first import: silences debug logging in release builds before anything runs.
import './src/utils/productionConsole';
import 'expo-router/entry';
import Constants, { ExecutionEnvironment } from 'expo-constants';

try {
  const isExpoGo = Constants?.executionEnvironment === ExecutionEnvironment?.StoreClient;
  // Only register headless background messaging handlers in standalone APK
  if (!isExpoGo) {
    require('./src/services/notification/backgroundHandlers');
  }
} catch (e) {
  console.warn('[index.js] backgroundHandlers setup error:', e);
}

// Meet Safe background location task: must be defined at bundle load, because the OS can start
// the app in the background (no screen mounted) to deliver locations.
try {
  require('./src/services/meetsafe/meetSafeLocationTask');
} catch (e) {
  console.warn('[index.js] Meet Safe location task setup error:', e);
}

