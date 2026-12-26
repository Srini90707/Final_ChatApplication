import React from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
// expo-image: decoded photos are cached in memory and on disk (no refetch on revisit).
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated, {
  interpolate,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { formatDisplayPhone } from '@/utils/phoneUtils';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export interface ProfileHeaderProps {
  // Navigation header props (for sub-screens like EditProfileScreen)
  title?: string;
  rightAction?: React.ReactNode;

  // Hero profile props (for ProfileScreen)
  name?: string;
  phone?: string | null;
  about?: string | null;
  profileImageUri?: string | null;
  initials?: string;
  isUploadingImage?: boolean;
  isTab?: boolean;
  onBack?: () => void;
  onAvatarPress?: () => void;
  onEditProfilePress?: () => void;
  onEditAboutPress?: () => void;
  onSettingsPress?: () => void;
  scrollY?: SharedValue<number>;
}

export const ProfileHeader: React.FC<ProfileHeaderProps> = ({
  title,
  rightAction,
  name = 'Your Name',
  phone,
  about = 'Available',
  profileImageUri,
  initials = 'U',
  isUploadingImage = false,
  isTab = false,
  onBack,
  onAvatarPress,
  onEditProfilePress,
  onEditAboutPress,
  onSettingsPress,
  scrollY,
}) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const cameraScale = useSharedValue(1);

  // All hooks run on every render, before the early return below: calling them only for the
  // full header broke the Rules of Hooks ("Rendered more hooks than during the previous render").
  // Stretch animation when pulling down
  const headerAnimatedStyle = useAnimatedStyle(() => {
    if (!scrollY) return {};
    const y = scrollY.value;
    if (y < 0) {
      const scale = 1 + -y / 200;
      return {
        transform: [{ scale }, { translateY: y / 2 }],
      };
    }
    return {};
  });

  // Avatar scale animation on scroll
  const avatarAnimatedStyle = useAnimatedStyle(() => {
    if (!scrollY) return {};
    const y = scrollY.value;
    if (y > 0) {
      const scale = interpolate(y, [0, 120], [1, 0.88], 'clamp');
      return {
        transform: [{ scale }],
      };
    }
    return {};
  });

  const cameraAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: cameraScale.value }],
  }));

  // If title is passed (e.g. in EditProfileScreen), render the compact navigation bar
  if (title) {
    return (
      <View
        style={[
          styles.simpleHeader,
          {
            backgroundColor: 'transparent',
            borderBottomWidth: 0,
            paddingTop: insets.top > 0 ? insets.top + 4 : 12,
          },
        ]}
      >
        <View style={styles.simpleHeaderContent}>
          {onBack ? (
            <TouchableOpacity
              style={[
                styles.simpleBackButton,
                theme.isDark && {
                  backgroundColor: theme.colors.surfaceElevated,
                  borderColor: theme.colors.border,
                },
              ]}
              onPress={onBack}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Ionicons name="arrow-back" size={22} color={theme.colors.textPrimary} />
            </TouchableOpacity>
          ) : (
            <View style={styles.simpleSpacer} />
          )}

          <Text style={[styles.simpleTitle, { color: theme.colors.textPrimary }]}>
            {title}
          </Text>

          {rightAction ? (
            <View style={styles.simpleRightAction}>{rightAction}</View>
          ) : (
            <View style={styles.simpleSpacer} />
          )}
        </View>
      </View>
    );
  }

  const handleAvatarPress = () => {
    onAvatarPress?.();
  };

  const handleCameraPressIn = () => {
    cameraScale.set(withSpring(0.88, { damping: 15, stiffness: 350 }));
  };

  const handleCameraPressOut = () => {
    cameraScale.set(withSpring(1, { damping: 15, stiffness: 350 }));
  };

  const formattedPhone = formatDisplayPhone(phone || undefined);

  return (
    <View style={styles.container}>
      {/* Gradient Hero Banner */}
      <Animated.View style={[styles.gradientWrapper, headerAnimatedStyle]}>
        <LinearGradient
          colors={theme.colors.primaryGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.gradient, { paddingTop: insets.top + 8 }]}
        >
          {/* Subtle Decorative Floating Bubbles for Visual Depth */}
          <View style={styles.decorativeBubble1} />
          <View style={styles.decorativeBubble2} />
          <View style={styles.decorativeBubble3} />

          {/* Top Bar Navigation */}
          <View style={styles.topBar}>
            {!isTab && onBack ? (
              <TouchableOpacity
                style={styles.glassButton}
                onPress={onBack}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Back"
              >
                <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
              </TouchableOpacity>
            ) : (
              <View style={styles.brandTitleContainer}>
                <Ionicons name="shield-checkmark" size={16} color="rgba(255, 255, 255, 0.85)" />
                <Text style={styles.brandTitle}>Profile</Text>
              </View>
            )}
          </View>
        </LinearGradient>
      </Animated.View>

      {/* 96px Avatar Floating Over Header */}
      <View style={styles.avatarSection}>
        <Animated.View style={[styles.avatarContainer, avatarAnimatedStyle]}>
          <TouchableOpacity
            style={[
              styles.avatarRing,
              {
                borderColor: theme.colors.surface,
                backgroundColor: theme.isDark ? theme.colors.surfaceElevated : '#ECEFFD',
              },
            ]}
            onPress={handleAvatarPress}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Change profile picture"
          >
            {profileImageUri ? (
              <Image source={{ uri: profileImageUri }} style={styles.avatarImage} />
            ) : (
              <LinearGradient
                colors={['#5465F0', '#8B6CF0']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.avatarFallback}
              >
                <Text style={styles.avatarInitials}>{initials}</Text>
              </LinearGradient>
            )}

            {isUploadingImage && (
              <View style={styles.uploadingOverlay}>
                <ActivityIndicator size="small" color="#FFFFFF" />
              </View>
            )}
          </TouchableOpacity>

          {/* Camera Badge with Spring Press Animation */}
          <AnimatedPressable
            style={[
              styles.cameraBadge,
              cameraAnimStyle,
              { borderColor: theme.colors.surface },
            ]}
            onPress={handleAvatarPress}
            onPressIn={handleCameraPressIn}
            onPressOut={handleCameraPressOut}
            accessibilityRole="button"
            accessibilityLabel="Update photo"
          >
            <LinearGradient
              colors={['#5465F0', '#8B6CF0']}
              style={styles.cameraGradient}
            >
              <Ionicons name="camera" size={14} color="#FFFFFF" />
            </LinearGradient>
          </AnimatedPressable>
        </Animated.View>

        {/* User Details (Name, Status) */}
        <View style={styles.userInfoContainer}>
          <Text style={[styles.userName, { color: theme.colors.textPrimary }]} numberOfLines={1}>
            {name}
          </Text>

          {/* Editable Status / About Line */}
          <TouchableOpacity
            style={[
              styles.statusPill,
              {
                backgroundColor: theme.colors.chipBackground,
                borderColor: theme.colors.chipBorder,
              },
            ]}
            onPress={onEditAboutPress || onEditProfilePress}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Change status"
          >
            <Text
              style={[styles.statusText, { color: theme.colors.textSecondary }]}
              numberOfLines={1}
            >
              {about}
            </Text>
            <Ionicons
              name="pencil-outline"
              size={12}
              color={theme.colors.textMuted}
              style={{ marginLeft: 5 }}
            />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  simpleHeader: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  simpleHeaderContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  simpleBackButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#ECEEF7',
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  simpleTitle: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  simpleRightAction: {
    minWidth: 36,
    alignItems: 'flex-end',
  },
  simpleSpacer: {
    width: 36,
  },

  container: {
    position: 'relative',
  },
  gradientWrapper: {
    width: SCREEN_WIDTH,
    overflow: 'hidden',
  },
  gradient: {
    paddingHorizontal: 20,
    paddingBottom: 48,
    position: 'relative',
  },
  decorativeBubble1: {
    position: 'absolute',
    top: -40,
    right: -20,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  decorativeBubble2: {
    position: 'absolute',
    bottom: -20,
    left: -40,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  decorativeBubble3: {
    position: 'absolute',
    top: 50,
    left: '40%',
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 40,
  },
  brandTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
  },
  brandTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  glassButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarSection: {
    alignItems: 'center',
    marginTop: -48,
    paddingHorizontal: 20,
  },
  avatarContainer: {
    position: 'relative',
  },
  avatarRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 8,
    backgroundColor: '#ECEFFD',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  avatarFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 34,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  uploadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cameraBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#5465F0',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 6,
    elevation: 4,
  },
  cameraGradient: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userInfoContainer: {
    alignItems: 'center',
    marginTop: 8,
  },
  userName: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  userPhone: {
    fontSize: 13.5,
    fontWeight: '500',
    marginTop: 2,
    textAlign: 'center',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4.5,
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 8,
  },
  statusText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
});
