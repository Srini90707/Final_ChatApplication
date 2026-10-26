import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useTheme } from '@/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface FilterChipProps {
  label: string;
  count?: number;
  isActive: boolean;
  onPress: () => void;
  showDot?: boolean;
  dotColor?: string;
}

export const FilterChip: React.FC<FilterChipProps> = ({
  label,
  count,
  isActive,
  onPress,
  showDot = false,
  dotColor,
}) => {
  const { theme } = useTheme();
  const scale = useSharedValue(1);

  const handlePressIn = () => {
    scale.value = withSpring(0.94, { damping: 15, stiffness: 350 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 350 });
  };

  const handlePress = () => {
    onPress();
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const activeGradient = theme.colors.primaryGradient;

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[styles.container, animatedStyle]}
      accessibilityRole="button"
      accessibilityState={{ selected: isActive }}
      accessibilityLabel={`${label} filter${count !== undefined ? `, ${count}` : ''}`}
    >
      {isActive ? (
        <LinearGradient
          colors={activeGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.pillActive}
        >
          {showDot && (
            <View style={[styles.dot, { backgroundColor: '#FFFFFF' }]} />
          )}
          <Text style={styles.textActive}>{label}</Text>
          {count !== undefined && count > 0 && (
            <View style={styles.badgeActive}>
              <Text style={styles.badgeTextActive}>{count > 99 ? '99+' : count}</Text>
            </View>
          )}
        </LinearGradient>
      ) : (
        <View
          style={[
            styles.pillInactive,
            {
              backgroundColor: theme.colors.chipBackground,
              borderColor: theme.colors.chipBorder,
            },
          ]}
        >
          {showDot && (
            <View style={[styles.dot, { backgroundColor: dotColor || theme.colors.online }]} />
          )}
          <Text style={[styles.textInactive, { color: theme.colors.textSecondary }]}>
            {label}
          </Text>
          {count !== undefined && count > 0 && (
            <View
              style={[
                styles.badgeInactive,
                { backgroundColor: theme.colors.surfaceVariant || 'rgba(0,0,0,0.06)' },
              ]}
            >
              <Text style={[styles.badgeTextInactive, { color: theme.colors.textSecondary }]}>
                {count > 99 ? '99+' : count}
              </Text>
            </View>
          )}
        </View>
      )}
    </AnimatedPressable>
  );
};

const styles = StyleSheet.create({
  container: {
    marginRight: 8,
  },
  pillActive: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 20,
    shadowColor: '#2575E6',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  pillInactive: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 13,
    borderRadius: 20,
    borderWidth: 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  textActive: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13.5,
  },
  textInactive: {
    fontWeight: '500',
    fontSize: 13.5,
  },
  badgeActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    marginLeft: 6,
  },
  badgeTextActive: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  badgeInactive: {
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    marginLeft: 6,
  },
  badgeTextInactive: {
    fontSize: 11,
    fontWeight: '600',
  },
});
