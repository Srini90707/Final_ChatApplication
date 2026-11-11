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

