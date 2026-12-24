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

export interface FABProps {
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  label?: string;
  visible?: boolean;
  accessibilityLabel?: string;
}

export const FAB: React.FC<FABProps> = ({
  onPress,
  icon = 'chatbubble-ellipses',
  label,
  visible = true,
  accessibilityLabel,
}) => {
  const { theme } = useTheme();
  const scale = useSharedValue(1);

  const handlePressIn = () => {
    scale.value = withSpring(0.92, { damping: 15, stiffness: 350 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 350 });
  };

  const handlePress = () => {
    onPress();
  };

  const animStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { scale: withSpring(visible ? scale.value : 0, { damping: 18, stiffness: 220 }) },
      ],
      opacity: withSpring(visible ? 1 : 0, { damping: 18, stiffness: 220 }),
    };
  });

  return (
    <Animated.View style={[styles.fabContainer, animStyle]} pointerEvents={visible ? 'auto' : 'none'}>
      <AnimatedPressable
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={styles.pressable}
        accessibilityRole="button"
        accessibilityLabel={label || 'New Chat'}
      >
        <LinearGradient
          colors={theme.colors.primaryGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.gradient, label ? styles.pillGradient : styles.circleGradient]}
        >
          <Ionicons name={icon} size={24} color="#FFFFFF" />
          {label ? <Text style={styles.label}>{label}</Text> : null}
        </LinearGradient>
      </AnimatedPressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  fabContainer: {
    position: 'absolute',
    right: 20,
    bottom: 96, // Floats comfortably above the bottom tab bar
    zIndex: 99,
    shadowColor: '#5465F0',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.38,
    shadowRadius: 14,
    elevation: 8,
  },
  pressable: {
    borderRadius: 28,
  },
  gradient: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleGradient: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  pillGradient: {
    height: 52,
    borderRadius: 26,
    paddingHorizontal: 20,
    flexDirection: 'row',
  },
  label: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
    marginLeft: 8,
  },
});
