import Constants, { ExecutionEnvironment } from 'expo-constants';

export const isExpoGo =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

export enum AndroidImportance {
  DEFAULT = 3,
  HIGH = 4,
  LOW = 2,
  MIN = 1,
  NONE = 0,
}

export enum AndroidVisibility {
  PRIVATE = 0,
  PUBLIC = 1,
  SECRET = -1,
}

export enum AndroidCategory {
  CALL = 'call',
  MESSAGE = 'msg',
  REMINDER = 'reminder',
  EVENT = 'event',
}

export enum AndroidStyle {
  BIGPICTURE = 0,
  BIGTEXT = 1,
  INBOX = 2,
  MESSAGING = 3,
}

export enum EventType {
  DISMISSED = 0,
  PRESS = 1,
  ACTION_PRESS = 2,
  DELIVERED = 3,
  TRIGGER_NOTIFICATION_CREATED = 7,
}

export interface Notification {
  id?: string;
  title?: string;
  body?: string;
  data?: { [key: string]: any };
  android?: any;
  ios?: any;
}

export interface DisplayedNotification {
  id?: string;
  date?: string;
  notification: Notification;
}

export interface InitialNotification {
  notification: Notification;
  pressAction: {
    id: string;
  };
  input?: string | { text: string };
}

export interface EventDetail {
  notification?: Notification;
  pressAction?: {
    id: string;
  };
  input?: string | { text: string };
}

export interface Event {
  type: EventType;
  detail: EventDetail;
}

let realNotifee: any = null;

if (!isExpoGo) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@notifee/react-native');
    realNotifee = mod.default || mod;
  } catch (err) {
    console.warn('[notifeeWrapper] Native @notifee/react-native not available:', err);
  }
}

interface INotifee {
  createChannel: (channel: any) => Promise<string>;
  deleteChannel: (channelId: string) => Promise<void>;
  displayNotification: (notification: Notification) => Promise<string>;
  cancelNotification: (id: string) => Promise<void>;
  cancelAllNotifications: () => Promise<void>;
  getDisplayedNotifications: () => Promise<DisplayedNotification[]>;
  requestPermission: () => Promise<{ authorizationStatus: number }>;
  getInitialNotification: () => Promise<InitialNotification | null>;
  onForegroundEvent: (callback: (event: Event) => void) => () => void;
  onBackgroundEvent: (callback: (event: Event) => Promise<any>) => void;
  isBatteryOptimizationEnabled: () => Promise<boolean>;
  openBatteryOptimizationSettings: () => Promise<void>;
  getPowerManagerInfo: () => Promise<{ manufacturer?: string; activity?: string | null }>;
  openPowerManagerSettings: () => Promise<void>;
  /** authorizationStatus: 1 = allowed, 0 = denied (Android). */
  getNotificationSettings: () => Promise<{ authorizationStatus: number }>;
  isChannelBlocked: (channelId: string) => Promise<boolean>;
}

const mockNotifee: INotifee = {
  createChannel: async (channel: any) => channel.id || 'default',
  deleteChannel: async (_channelId: string) => {},
  displayNotification: async (notification: any) => {
    console.log('[ExpoGo Notifee Fallback] Notification:', notification?.title, notification?.body);
    return notification?.id || 'mock-id';
  },
  cancelNotification: async (_id: string) => {},
  cancelAllNotifications: async () => {},
  getDisplayedNotifications: async () => [],
  requestPermission: async () => ({ authorizationStatus: 1 }),
  getInitialNotification: async () => null,
  onForegroundEvent: (_callback: (event: Event) => void) => () => {},
  onBackgroundEvent: (_callback: (event: Event) => Promise<any>) => {},
  isBatteryOptimizationEnabled: async () => false,
  openBatteryOptimizationSettings: async () => {},
  getPowerManagerInfo: async () => ({ activity: null }),
  openPowerManagerSettings: async () => {},
  getNotificationSettings: async () => ({ authorizationStatus: 1 }),
  isChannelBlocked: async (_channelId: string) => false,
};

const safeNotifee: INotifee = realNotifee || mockNotifee;

export default safeNotifee;
export { safeNotifee as notifee };
