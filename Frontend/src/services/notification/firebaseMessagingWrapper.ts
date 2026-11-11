import Constants, { ExecutionEnvironment } from 'expo-constants';

export const isExpoGo =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export interface RemoteMessage {
  messageId?: string;
  data?: { [key: string]: string };
  notification?: {
    title?: string;
    body?: string;
  };
  sentTime?: number;
  ttl?: number;
}

let realGetMessaging: any = null;
let realSetBackgroundMessageHandler: any = null;
let realOnMessage: any = null;

if (!isExpoGo) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const messagingModule = require('@react-native-firebase/messaging');
    realGetMessaging = messagingModule.getMessaging;
    realSetBackgroundMessageHandler = messagingModule.setBackgroundMessageHandler;
    realOnMessage = messagingModule.onMessage;
  } catch (err) {
    console.warn('[firebaseMessagingWrapper] Native Firebase Messaging not available:', err);
  }
}

export const getMessaging = realGetMessaging || (() => ({}));
export const setBackgroundMessageHandler =
  realSetBackgroundMessageHandler ||
  ((_handler: (message: RemoteMessage) => Promise<any>) => {});
export const onMessage =
  realOnMessage ||
  ((_messaging: any, _listener: (message: RemoteMessage) => any) => () => {});
