import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme';

/** Bubble layout (side + width) shaped like a typical conversation, newest at the bottom. */
const BUBBLES: { mine: boolean; width: `${number}%`; tall?: boolean }[] = [
  { mine: false, width: '58%' },
  { mine: false, width: '40%' },
  { mine: true, width: '64%', tall: true },
  { mine: false, width: '48%' },
  { mine: true, width: '36%' },
  { mine: true, width: '54%' },
  { mine: false, width: '62%', tall: true },
  { mine: true, width: '44%' },
];

/**
 * Placeholder shown while a conversation loads for the first time (nothing cached yet).
 * It occupies the same area and bottom-anchored layout as the message list, so the switch to real
 * messages does not shift the screen the way a centred spinner did. One shared native-driven pulse
 * animates every bubble.
 */
export const MessageListSkeleton: React.FC = () => {
  const { theme } = useTheme();
  const [opacity] = useState(() => new Animated.Value(0.45));

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.9, duration: 750, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 750, useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity]);

  const otherColor = theme.colors.surfaceVariant;
  const mineColor = theme.isDark ? 'rgba(84, 101, 240, 0.28)' : 'rgba(84, 101, 240, 0.16)';

  return (
    <View
      style={styles.container}
      accessibilityRole="progressbar"
      accessibilityLabel="Loading conversation"
    >
      <Animated.View style={[styles.inner, { opacity }]}>
        {BUBBLES.map((bubble, index) => (
          <View
            key={index}
            style={[
              styles.bubble,
              bubble.tall && styles.bubbleTall,
              {
                width: bubble.width,
                alignSelf: bubble.mine ? 'flex-end' : 'flex-start',
                backgroundColor: bubble.mine ? mineColor : otherColor,
                borderBottomRightRadius: bubble.mine ? 6 : 18,
                borderBottomLeftRadius: bubble.mine ? 18 : 6,
              },
            ]}
          />
        ))}
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 14,
    paddingBottom: 16,
  },
  inner: {
    gap: 8,
  },
  bubble: {
    height: 38,
    borderRadius: 18,
  },
  bubbleTall: {
    height: 58,
  },
});
