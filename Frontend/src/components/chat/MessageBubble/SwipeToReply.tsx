import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { haptics } from '@/utils/haptics';

/** How far (pt) a message is dragged before letting go replies to it. */
const REPLY_THRESHOLD = 64;
/** Past the threshold the bubble follows the finger more slowly, up to this far. */
const MAX_DRAG = 96;

export interface SwipeToReplyProps {
  enabled: boolean;
  onReply: () => void;
  iconColor: string;
  children: React.ReactNode;
}

/**
 * Drag a message to the right to reply to it. A haptic tick marks the point where letting go
 * replies; dragging back before letting go cancels. Vertical scrolling of the chat is left alone:
 * the drag only starts after a clear move to the right.
 */
export const SwipeToReply: React.FC<SwipeToReplyProps> = ({ enabled, onReply, iconColor, children }) => {
  const tx = useSharedValue(0);
  const armed = useSharedValue(false);

  const tick = useCallback(() => haptics.light(), []);

  const pan = usePanGesture({
    enabled,
    // Starts only on a move to the right; a vertical move first lets the list scroll instead.
    activeOffsetX: 14,
    failOffsetY: [-12, 12],
    onUpdate: (e) => {
      'worklet';
      const x = Math.max(0, e.translationX);
      tx.value = x <= REPLY_THRESHOLD ? x : Math.min(MAX_DRAG, REPLY_THRESHOLD + (x - REPLY_THRESHOLD) * 0.35);
      const nowArmed = x >= REPLY_THRESHOLD;
      if (nowArmed !== armed.value) {
        armed.value = nowArmed;
        if (nowArmed) scheduleOnRN(tick);
      }
    },
    onDeactivate: (e) => {
      'worklet';
      if (armed.value && !e.canceled) scheduleOnRN(onReply);
    },
    onFinalize: () => {
      'worklet';
      armed.value = false;
      tx.value = withTiming(0, { duration: 180 });
    },
  });

  const bubbleStyle = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }] }));
  const iconStyle = useAnimatedStyle(() => ({
    opacity: interpolate(tx.value, [12, REPLY_THRESHOLD], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(tx.value, [12, REPLY_THRESHOLD], [0.6, 1], 'clamp') }],
  }));

  if (!enabled) return <>{children}</>;

  return (
    <GestureDetector gesture={pan}>
      <View collapsable={false}>
        <Animated.View style={[styles.icon, iconStyle]} pointerEvents="none">
          <View style={styles.iconCircle}>
            <Ionicons name="arrow-undo" size={16} color={iconColor} />
          </View>
        </Animated.View>
        <Animated.View style={bubbleStyle}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
};

const styles = StyleSheet.create({
  icon: {
    position: 'absolute',
    left: 10,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  iconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(127, 127, 127, 0.18)',
  },
});
