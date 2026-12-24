import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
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
  icon?: keyof typeof Ionicons.glyphMap;
  showCount?: boolean;
}

export const FilterChip: React.FC<FilterChipProps> = ({
  label,
  count,
  isActive,
  onPress,
  showDot = false,
  dotColor,
  icon,
  showCount = false,
}) => {
  const { theme } = useTheme();
  const scale = useSharedValue(1);
  const isDark = theme.isDark;

  const handlePressIn = () => {
    scale.value = withSpring(0.96, { damping: 15, stiffness: 350 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 350 });
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const chipKey = label.toLowerCase();
  const isOnlineChip = chipKey === 'online' || showDot;

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[styles.container, animatedStyle]}
      accessibilityRole="button"
      accessibilityState={{ selected: isActive }}
      accessibilityLabel={`${label} filter${count !== undefined ? `, ${count}` : ''}`}
    >
      {isActive ? (
        /* Active State: Clean, uniform brand pill like WhatsApp / Telegram */
        <LinearGradient
          colors={['#5465F0', '#4F5FE6']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.pillActive}
        >
          {icon && (
            <Ionicons
              name={icon}
              size={14}
              color="#FFFFFF"
              style={styles.iconStyle}
            />
          )}

          {isOnlineChip && (
            <View style={styles.onlineDotWrapper}>
              <View style={[styles.onlineDotRing, { backgroundColor: 'rgba(255, 255, 255, 0.35)' }]} />
              <View style={[styles.onlineDotCore, { backgroundColor: '#FFFFFF' }]} />
            </View>
          )}

          <Text style={styles.textActive}>{label}</Text>

          {showCount && count !== undefined && count > 0 && (
            <View style={styles.badgeActive}>
              <Text style={styles.badgeTextActive}>
                {count > 99 ? '99+' : count}
              </Text>
            </View>
          )}
        </LinearGradient>
      ) : (
        /* Inactive State: Clean, subtle pill like WhatsApp / Telegram */
        <View
          style={[
            styles.pillInactive,
            {
              backgroundColor: isDark ? '#2A2F4F' : '#EEF0F8',
              borderColor: isDark ? '#3A4063' : '#E3E6F2',
            },
          ]}
        >
          {icon && (
            <Ionicons
              name={icon}
              size={14}
              color={isDark ? '#A6ACC8' : '#646B8C'}
              style={styles.iconStyle}
            />
          )}

          {isOnlineChip && (
            <View style={styles.onlineDotWrapper}>
              <View
                style={[
                  styles.onlineDotRing,
                  { backgroundColor: 'rgba(20, 184, 166, 0.25)' },
                ]}
              />
              <View
                style={[
                  styles.onlineDotCore,
                  { backgroundColor: dotColor || '#14B8A6' },
                ]}
              />
            </View>
          )}

          <Text
            style={[
              styles.textInactive,
              { color: isDark ? '#A6ACC8' : '#4A5175' },
            ]}
          >
            {label}
          </Text>

          {showCount && count !== undefined && count > 0 && (
            <View
              style={[
                styles.badgeInactive,
                {
                  backgroundColor: isDark ? '#3A4063' : '#E3E6F2',
                },
              ]}
            >
              <Text
                style={[
                  styles.badgeTextInactive,
                  { color: isDark ? '#A6ACC8' : '#646B8C' },
                ]}
              >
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
    height: 34,
    paddingHorizontal: 16,
    borderRadius: 17,
    shadowColor: '#5465F0',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  pillInactive: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 34,
    paddingHorizontal: 16,
    borderRadius: 17,
    borderWidth: 1,
  },
  iconStyle: {
    marginRight: 6,
  },
  onlineDotWrapper: {
    width: 14,
    height: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  onlineDotRing: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  onlineDotCore: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  textActive: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13.5,
    letterSpacing: 0.1,
  },
  textInactive: {
    fontWeight: '600',
    fontSize: 13.5,
    letterSpacing: 0.1,
  },
  badgeActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 1,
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
    paddingVertical: 1,
    marginLeft: 6,
  },
  badgeTextInactive: {
    fontSize: 11,
    fontWeight: '700',
  },
});
