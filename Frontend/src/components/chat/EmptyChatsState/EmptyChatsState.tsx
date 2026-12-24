import React, { useEffect } from 'react';
import {
  RefreshControlProps,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '@/theme';

export interface EmptyChatsStateProps {
  onStartNewChat?: () => void;
  onDiscoverPress?: () => void;
  /** Optional secondary action: open the QR scanner to add a contact. */
  onScanQrPress?: () => void;
  /** Optional pull-to-refresh for the screen hosting this empty state. */
  refreshControl?: React.ReactElement<RefreshControlProps>;
}

const ACCENT = '#5465F0';

/**
 * Shown on the Chats tab when there are no conversations yet. Intentionally quiet: one soft icon,
 * a short message and a single clear action, vertically centred in the free space.
 */
export const EmptyChatsState: React.FC<EmptyChatsStateProps> = ({
  onStartNewChat,
  onDiscoverPress,
  onScanQrPress,
  refreshControl,
}) => {
  const { theme } = useTheme();
  const isDark = theme.isDark;
  const handleAction = onDiscoverPress || onStartNewChat;

  // A slow, subtle float on the icon so the screen doesn't feel frozen.
  const floatY = useSharedValue(0);
  useEffect(() => {
    floatY.value = withRepeat(
      withSequence(
        withTiming(-4, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 2200, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      true
    );
  }, [floatY]);
  const floatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }],
  }));

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      refreshControl={refreshControl}
      showsVerticalScrollIndicator={false}
      bounces={Boolean(refreshControl)}
    >
      <Animated.View
        style={[
          styles.iconRing,
          { backgroundColor: isDark ? 'rgba(84, 101, 240, 0.12)' : '#EEF0FE' },
          floatStyle,
        ]}
      >
        <View
          style={[
            styles.iconCore,
            { backgroundColor: isDark ? 'rgba(84, 101, 240, 0.22)' : '#DDE1FD' },
          ]}
        >
          <Ionicons name="chatbubbles" size={30} color={ACCENT} />
        </View>
      </Animated.View>

      <Text style={[styles.title, { color: isDark ? '#F5F6FC' : '#1F2440' }]}>
        No chats yet
      </Text>
      <Text style={[styles.subtitle, { color: isDark ? '#A6ACC8' : '#646B8C' }]}>
        Find people you know and start a secure conversation.
      </Text>

      {handleAction && (
        <TouchableOpacity
          onPress={handleAction}
          activeOpacity={0.85}
          style={styles.primaryButton}
          accessibilityRole="button"
          accessibilityLabel="Discover people"
        >
          <Ionicons name="person-add-outline" size={17} color="#FFFFFF" />
          <Text style={styles.primaryButtonText}>Discover People</Text>
        </TouchableOpacity>
      )}

      {onScanQrPress && (
        <TouchableOpacity
          onPress={onScanQrPress}
          activeOpacity={0.7}
          style={styles.secondaryButton}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Scan a QR code"
        >
          <Ionicons name="qr-code-outline" size={15} color={ACCENT} />
          <Text style={styles.secondaryButtonText}>Scan a QR code</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    // Clears the bottom tab bar and nudges the block slightly above true centre.
    paddingBottom: 120,
  },
  iconRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  iconCore: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.3,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 260,
    marginBottom: 22,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 22,
    borderRadius: 22,
    backgroundColor: ACCENT,
    shadowColor: ACCENT,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 16,
  },
  secondaryButtonText: {
    color: ACCENT,
    fontSize: 14,
    fontWeight: '600',
  },
});
