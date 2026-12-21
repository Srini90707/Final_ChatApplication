import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/**
 * Fire-and-forget haptic feedback. Never throws and never blocks the UI: unsupported platforms
 * (web) and devices without a haptic engine simply do nothing.
 */
const run = (task: () => Promise<void>) => {
  if (Platform.OS === 'web') return;
  task().catch(() => {});
};

export const haptics = {
  /** Light tap: confirms an action such as sending a message. */
  light: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Medium tap: a long-press that opens a menu. */
  medium: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
};
