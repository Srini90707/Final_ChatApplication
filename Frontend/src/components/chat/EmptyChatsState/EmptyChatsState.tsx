import React, { useEffect } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { GradientButton } from '@/components/common';
import { useTheme } from '@/theme';

export interface EmptyChatsStateProps {
  onStartNewChat?: () => void;
  onDiscoverPress?: () => void;
}

export const EmptyChatsState: React.FC<EmptyChatsStateProps> = ({
  onStartNewChat,
  onDiscoverPress,
}) => {
  const { theme } = useTheme();
  const handleAction = onDiscoverPress || onStartNewChat;

  // Reanimated gentle floating animation for the center illustration
  const floatY = useSharedValue(0);
  const badgeScale = useSharedValue(1);
  const ringScale = useSharedValue(1);

  useEffect(() => {
    // Gentle 60fps vertical float
    floatY.value = withRepeat(
      withSequence(
        withTiming(-8, { duration: 2200, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 2200, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      true
    );

    // Subtle breathing pulse for glow rings
    ringScale.value = withRepeat(
      withSequence(
        withTiming(1.05, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.96, { duration: 2800, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      true
    );

    // Subtle counter-float for badges
    badgeScale.value = withRepeat(
      withSequence(
        withTiming(1.12, { duration: 1800, easing: Easing.inOut(Easing.quad) }),
        withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      true
    );
  }, []);

  const animatedFloatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }],
  }));

  const animatedRingStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ringScale.value }],
  }));

  const animatedBadgeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: badgeScale.value }],
  }));

  const handleSyncContacts = () => {
    Alert.alert(
      'Sync Contacts',
      'Contact syncing is active. Your friends who use ChatApp will appear automatically.',
      [{ text: 'Got it' }]
    );
  };

  return (
    <View style={styles.container}>
      {/* Rich Layered Gradient Blobs & Floating Illustration */}
      <View style={styles.illustrationArea}>
        {/* Outermost ambient glowing ring */}
        <Animated.View
          style={[
            styles.outerAmbientRing,
            {
              backgroundColor: theme.isDark
                ? 'rgba(37, 117, 230, 0.08)'
                : 'rgba(37, 117, 230, 0.06)',
            },
            animatedRingStyle,
          ]}
        />

        {/* Middle soft gradient ring */}
        <View
          style={[
            styles.middleSoftRing,
            {
              backgroundColor: theme.isDark
                ? 'rgba(37, 117, 230, 0.16)'
                : 'rgba(235, 243, 254, 0.9)',
            },
          ]}
        >
          {/* Main Floating Center Bubble */}
          <Animated.View style={[styles.centerBubbleWrapper, animatedFloatStyle]}>
            <LinearGradient
              colors={['#2575E6', '#5B5BF0']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.centerGradientBlob}
            >
              <Ionicons name="chatbubbles" size={38} color="#FFFFFF" />
            </LinearGradient>
          </Animated.View>
        </View>

        {/* Floating Accent Badge Top-Right (Sparkles) */}
        <Animated.View style={[styles.floatingBadgeTop, animatedBadgeStyle]}>
          <LinearGradient
            colors={['#38BDF8', '#2563EB']}
            style={styles.badgeGradient}
          >
            <Ionicons name="sparkles" size={13} color="#FFFFFF" />
          </LinearGradient>
        </Animated.View>

        {/* Floating Accent Badge Bottom-Left (People) */}
        <Animated.View style={[styles.floatingBadgeBottom, animatedBadgeStyle]}>
          <LinearGradient
            colors={['#8B5CF6', '#6366F1']}
            style={styles.badgeGradient}
          >
            <Ionicons name="people" size={13} color="#FFFFFF" />
          </LinearGradient>
        </Animated.View>
      </View>

      {/* Modern Typography Hierarchy */}
      <Text style={[styles.title, { color: theme.colors.textPrimary }]}>
        Your conversations start here
      </Text>
      <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
        Connect with friends and colleagues to start chatting and calling securely.
      </Text>

      {/* Primary Action Button (Gradient with Arrow & Spring Feedback) */}
      <View style={styles.buttonWrapper}>
        <GradientButton
          title="Discover People"
          icon="arrow-forward"
          iconPosition="right"
          onPress={handleAction}
          style={styles.primaryButton}
        />
      </View>

      {/* Secondary Text Link */}
      <TouchableOpacity
        onPress={handleSyncContacts}
        style={styles.secondaryLink}
        activeOpacity={0.7}
        hitSlop={{ top: 12, bottom: 12, left: 16, right: 16 }}
      >
        <Ionicons name="sync-outline" size={15} color={theme.colors.primary} style={{ marginRight: 6 }} />
        <Text style={[styles.secondaryLinkText, { color: theme.colors.primary }]}>
          Sync contacts or invite friends
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingVertical: 24,
  },
  illustrationArea: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
    width: 180,
    height: 180,
  },
  outerAmbientRing: {
    position: 'absolute',
    width: 176,
    height: 176,
    borderRadius: 88,
  },
  middleSoftRing: {
    width: 124,
    height: 124,
    borderRadius: 62,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBubbleWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerGradientBlob: {
    width: 82,
    height: 82,
    borderRadius: 41,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2575E6',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.38,
    shadowRadius: 16,
    elevation: 8,
  },
  floatingBadgeTop: {
    position: 'absolute',
    top: 14,
    right: 22,
    borderRadius: 16,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  floatingBadgeBottom: {
    position: 'absolute',
    bottom: 18,
    left: 20,
    borderRadius: 15,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    shadowColor: '#8B5CF6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  badgeGradient: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.4,
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 14.5,
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 300,
    marginBottom: 30,
  },
  buttonWrapper: {
    width: '100%',
    maxWidth: 290,
  },
  primaryButton: {
    width: '100%',
  },
  secondaryLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    paddingVertical: 6,
  },
  secondaryLinkText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
});
