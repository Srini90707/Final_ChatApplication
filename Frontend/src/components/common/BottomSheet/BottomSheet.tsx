import React, { useEffect, useState } from 'react';
import {
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';

export interface BottomSheetOption {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  destructive?: boolean;
  color?: string;
  showChevron?: boolean;
}

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  options?: BottomSheetOption[];
  children?: React.ReactNode;
  /** Show the full-width Cancel button at the bottom (default true). */
  showCancel?: boolean;
  /** Optional element rendered at the right of a left-aligned header. */
  headerRight?: React.ReactNode;
  /** Header alignment (default 'center'). */
  headerAlign?: 'center' | 'left';
}

const OFFSCREEN = Dimensions.get('window').height;

export const BottomSheet: React.FC<BottomSheetProps> = ({
  visible,
  onClose,
  title,
  subtitle,
  options,
  children,
  showCancel = true,
  headerRight,
  headerAlign = 'center',
}) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const translateY = useSharedValue(OFFSCREEN);
  const opacity = useSharedValue(0);
  // Stay mounted while the closing animation runs, so the sheet slides
  // away smoothly instead of vanishing.
  const [mounted, setMounted] = useState(visible);
  // Opening mounts the sheet in the same render (state adjusted from a prop change).
  if (visible && !mounted) {
    setMounted(true);
  }

  useEffect(() => {
    if (visible) {
      // Smooth ease-out slide, no spring overshoot (the "jump").
      opacity.value = withTiming(1, { duration: 220 });
      translateY.value = withTiming(0, {
        duration: 260,
        easing: Easing.out(Easing.cubic),
      });
    } else if (mounted) {
      opacity.value = withTiming(0, { duration: 180 });
      translateY.value = withTiming(
        OFFSCREEN,
        { duration: 200, easing: Easing.in(Easing.cubic) },
        (finished) => {
          if (finished) runOnJS(setMounted)(false);
        }
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const animatedBackdropStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const animatedSheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  if (!mounted) return null;

  return (
    <Modal
      transparent
      visible={mounted}
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        {/* Backdrop */}
        <Animated.View style={[styles.backdrop, animatedBackdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>

        {/* Sliding Sheet */}
        <Animated.View
          style={[
            styles.sheetContainer,
            {
              backgroundColor: theme.colors.surface,
              paddingBottom: Math.max(insets.bottom, 16) + 6,
            },
            animatedSheetStyle,
          ]}
        >
          {/* Grab Handle */}
          <View style={styles.handleContainer}>
            <View
              style={[
                styles.handle,
                { backgroundColor: theme.isDark ? '#3A4063' : '#D3D7EA' },
              ]}
            />
          </View>

          {/* Header Title */}
          {(title || subtitle) && (
            <View
              style={[
                styles.header,
                headerAlign === 'left' && styles.headerLeft,
              ]}
            >
              <View style={headerAlign === 'left' ? styles.headerTextLeft : undefined}>
              {title && (
                <Text
                  style={[
                    styles.title,
                    headerAlign === 'left' && styles.textLeft,
                    { color: theme.colors.textPrimary },
                  ]}
                >
                  {title}
                </Text>
              )}
              {subtitle && (
                <Text
                  style={[
                    styles.subtitle,
                    headerAlign === 'left' && styles.textLeft,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {subtitle}
                </Text>
              )}
              </View>
              {headerAlign === 'left' && headerRight}
            </View>
          )}

          {/* Custom Content */}
          {children}

          {/* Standard Options */}
          {options && options.length > 0 && (
            <View style={styles.optionsList}>
              {options.map((option, index) => {
                const isDestructive = option.destructive;
                const textColor =
                  option.color ||
                  (isDestructive ? '#EF4444' : theme.colors.textPrimary);
                const iconColor =
                  option.color ||
                  (isDestructive ? '#EF4444' : theme.isDark ? '#A6ACC8' : '#4A5175');

                const iconBgColor = isDestructive
                  ? theme.isDark
                    ? 'rgba(239, 68, 68, 0.15)'
                    : 'rgba(239, 68, 68, 0.08)'
                  : option.color
                  ? `${option.color}15`
                  : theme.isDark
                  ? 'rgba(255, 255, 255, 0.06)'
                  : '#EEF0F8';

                return (
                  <TouchableOpacity
                    key={index}
                    style={[
                      styles.optionItem,
                      index < options.length - 1 && [
                        styles.optionBorder,
                        { borderBottomColor: theme.isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.05)' },
                      ],
                    ]}
                    onPress={() => {
                      onClose();
                      option.onPress();
                    }}
                    activeOpacity={0.65}
                  >
                    {option.icon && (
                      <View
                        style={[
                          styles.optionIconContainer,
                          { backgroundColor: iconBgColor },
                        ]}
                      >
                        <Ionicons name={option.icon} size={20} color={iconColor} />
                      </View>
                    )}
                    <Text style={[styles.optionLabel, { color: textColor }]}>
                      {option.label}
                    </Text>
                    {option.showChevron && (
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={theme.colors.textMuted}
                      />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Cancel button */}
          {showCancel && (
          <TouchableOpacity
            style={[
              styles.cancelButton,
              {
                backgroundColor: theme.isDark ? '#2A2F4F' : '#EEF0F8',
                borderColor: theme.isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.04)',
              },
            ]}
            onPress={onClose}
            activeOpacity={0.7}
          >
            <Text style={[styles.cancelText, { color: theme.colors.textSecondary }]}>
              Cancel
            </Text>
          </TouchableOpacity>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  sheetContainer: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 20,
  },
  handleContainer: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  header: {
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  headerTextLeft: {
    flex: 1,
  },
  textLeft: {
    textAlign: 'left',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
  },
  optionsList: {
    marginTop: 8,
    borderRadius: 16,
    overflow: 'hidden',
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  optionBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  optionLabel: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '500',
    letterSpacing: -0.1,
  },
  cancelButton: {
    marginTop: 10,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
