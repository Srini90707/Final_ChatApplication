import React, { useEffect } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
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
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  visible,
  onClose,
  title,
  subtitle,
  options,
  children,
}) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const translateY = useSharedValue(400);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      opacity.value = withTiming(1, { duration: 200 });
      translateY.value = withSpring(0, { damping: 20, stiffness: 250 });
    } else {
      opacity.value = withTiming(0, { duration: 150 });
      translateY.value = withTiming(400, { duration: 200 });
    }
  }, [visible, opacity, translateY]);

  const animatedBackdropStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const animatedSheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  if (!visible) return null;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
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
                { backgroundColor: theme.isDark ? '#334155' : '#CBD5E1' },
              ]}
            />
          </View>

          {/* Header Title */}
          {(title || subtitle) && (
            <View style={styles.header}>
              {title && (
                <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
                  {title}
                </Text>
              )}
              {subtitle && (
                <Text
                  style={[styles.subtitle, { color: theme.colors.textSecondary }]}
                >
                  {subtitle}
                </Text>
              )}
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
                  (isDestructive ? '#EF4444' : theme.colors.primary);

                const iconBgColor = isDestructive
                  ? 'rgba(239, 68, 68, 0.12)'
                  : option.color
                  ? `${option.color}15`
                  : theme.isDark
                  ? 'rgba(59, 130, 246, 0.12)'
                  : '#EFF6FF';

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
          <TouchableOpacity
            style={[
              styles.cancelButton,
              {
                backgroundColor: theme.isDark ? '#1E293B' : '#F1F5F9',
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
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 20,
  },
  handleContainer: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  handle: {
    width: 42,
    height: 4.5,
    borderRadius: 3,
  },
  header: {
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
  },
  optionsList: {
    marginTop: 10,
    borderRadius: 16,
    overflow: 'hidden',
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  optionBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  optionIconContainer: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  optionLabel: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
  },
  cancelButton: {
    marginTop: 14,
    paddingVertical: 13,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
