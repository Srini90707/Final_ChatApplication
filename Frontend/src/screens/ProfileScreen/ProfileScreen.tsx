import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Alert,
  Modal,
  TouchableOpacity,
  Pressable,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  PressableProps,
  StyleProp,
  ViewStyle,
} from 'react-native';
// expo-image: decoded photos are cached in memory and on disk (no refetch on revisit).
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useAuth } from '@/context/AuthContext';
import {
  AppButton,
  AtmosphericBackground,
  BottomSheet,
  ConfirmDialog,
  LoadingView,
  ErrorView,
} from '@/components/common';
import { apiClient } from '@/services/api/apiClient';
import { connectionApi } from '@/services/connection/connectionApi';
import { USER_ENDPOINTS } from '@/config/api';
import { ThemeMode, useTheme, useThemedStyles } from '@/theme';
import { BackendUserDto } from '@/types/auth';
import { formatDisplayPhone } from '@/utils/phoneUtils';
import { createStyles } from './ProfileScreen.styles';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { toImageUri } from '@/utils/imageUri';

/**
 * Profile photos are uploaded at 1080x1080 JPEG (~150-250 KB) instead of the full camera
 * resolution (often 3-10 MB). They used to be 320x320, which was blurry when opened full screen
 * (stretched about 3x across a phone screen). Lists show them small from the on-disk image cache,
 * so the larger file downloads once per contact. The server stores them in S3; lists only carry
 * the photo's URL.
 */
const AVATAR_SIZE_PX = 1080;
const AVATAR_JPEG_QUALITY = 0.82;

async function toAvatarBase64(asset?: { uri: string; width?: number }): Promise<string | null> {
  if (!asset?.uri) return null;
  // Never enlarge a smaller photo: that only makes the file bigger, not sharper.
  const size = asset.width && asset.width > 0 ? Math.min(AVATAR_SIZE_PX, Math.round(asset.width)) : AVATAR_SIZE_PX;
  const result = await manipulateAsync(asset.uri, [{ resize: { width: size, height: size } }], {
    compress: AVATAR_JPEG_QUALITY,
    format: SaveFormat.JPEG,
    base64: true,
  });
  return result.base64 || null;
}

const getInitials = (name?: string | null): string => {
  if (!name || !name.trim()) return 'VV';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].substring(0, 2).toUpperCase();
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const PRESS_SPRING = { damping: 15, stiffness: 400 };

/** Tappable surface that shrinks slightly while pressed and gives a light haptic tick on tap. */
const PressableScale: React.FC<
  Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; children?: React.ReactNode }
> = ({ style, onPress, children, ...rest }) => {
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <AnimatedPressable
      {...rest}
      style={[style, animStyle]}
      onPressIn={() => {
        scale.set(withSpring(0.96, PRESS_SPRING));
      }}
      onPressOut={() => {
        scale.set(withSpring(1, PRESS_SPRING));
      }}
      onPress={(e) => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
    >
      {children}
    </AnimatedPressable>
  );
};

export interface ProfileScreenProps {
  isTab?: boolean;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({ isTab = false }) => {
  const router = useRouter();
  const scrollViewRef = useRef<any>(null);

  useFocusEffect(
    useCallback(() => {
      scrollViewRef.current?.scrollTo({ y: 0, animated: false });
    }, [])
  );
  const insets = useSafeAreaInsets();
  const { user, isLoading, logout, updateUser } = useAuth();
  const { theme, themeMode, setThemeMode } = useTheme();
  const styles = useThemedStyles(createStyles);
  const isDark = theme.isDark;

  const iconColor = '#5465F0';
  const chevronColor = isDark ? '#565D80' : '#B4B9D2';

  const [showThemeModal, setShowThemeModal] = useState(false);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);

  // Edit Name Popup Modal State
  const [showEditNameModal, setShowEditNameModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [isSavingName, setIsSavingName] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);

  // Profile Image Edit & Modal State
  const [showImageOptionsModal, setShowImageOptionsModal] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  // Blocked Contacts Modal State
  const [showBlockedModal, setShowBlockedModal] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState<BackendUserDto[]>([]);
  const [isLoadingBlocked, setIsLoadingBlocked] = useState(false);

  // Retrieve latest profile details from the database on mount
  const hasFetchedRef = useRef(false);
  useEffect(() => {
    if (hasFetchedRef.current) return;
    const userPhone = user?.mobileNumber || user?.id;
    if (!userPhone) return;
    hasFetchedRef.current = true;

    const fetchLatestProfile = async () => {
      try {
        const remoteUser = await apiClient.get<{
          number: string;
          name: string;
          profileImage?: string;
          about?: string;
        }>(`${USER_ENDPOINTS.GET_USER_BY_NUMBER}/${encodeURIComponent(userPhone)}`);

        if (
          remoteUser &&
          (remoteUser.name !== user.name ||
            remoteUser.profileImage !== user.profileImage ||
            remoteUser.about !== user.about)
        ) {
          await updateUser({
            name: remoteUser.name || user.name,
            profileImage: remoteUser.profileImage,
            about: remoteUser.about,
          });
        }
      } catch (err) {
        console.warn('Could not refresh profile from backend:', err);
      }
    };

    fetchLatestProfile();
  }, [user, updateUser]);

  const profileImageUri = useMemo(() => {
    if (!user) return null;
    if (user.profileImage) {
      return toImageUri(user.profileImage);
    }
    if (user.avatar) {
      return user.avatar;
    }
    return null;
  }, [user]);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(main)');
    }
  }, [router]);

  const handleOpenEditName = useCallback(() => {
    setEditName(user?.name || '');
    setNameError(null);
    setShowEditNameModal(true);
  }, [user]);

  const handleSaveName = useCallback(async () => {
    const trimmed = editName.trim();
    if (!trimmed) {
      setNameError('Name cannot be empty.');
      return;
    }
    if (trimmed.length < 2) {
      setNameError('Name must be at least 2 characters.');
      return;
    }
    if (trimmed.length > 50) {
      setNameError('Name must be 50 characters or less.');
      return;
    }

    if (trimmed === user?.name) {
      setShowEditNameModal(false);
      return;
    }

    setNameError(null);
    setIsSavingName(true);

    try {
      const userPhone = user?.mobileNumber || user?.id;
      if (!userPhone) {
        throw new Error('User phone number not found.');
      }

      await apiClient.put(
        `${USER_ENDPOINTS.UPDATE_USER}/${encodeURIComponent(userPhone)}`,
        { number: userPhone, name: trimmed },
        { requiresAuth: true }
      );

      await updateUser({ name: trimmed });
      setShowEditNameModal(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update name in database.';
      setNameError(msg);
    } finally {
      setIsSavingName(false);
    }
  }, [editName, user, updateUser]);

  const handleSaveProfileImage = useCallback(
    async (base64Data: string) => {
      const userPhone = user?.mobileNumber || user?.id;
      if (!userPhone) {
        Alert.alert('Error', 'User phone number not found.');
        return;
      }

      setIsUploadingImage(true);
      try {
        // The server stores the photo in S3 and answers with its URL (/avatars/<uuid>.jpg).
        const saved = await apiClient.put<{ profileImage?: string | null }>(
          `${USER_ENDPOINTS.UPDATE_USER}/${encodeURIComponent(userPhone)}`,
          { number: userPhone, profileImage: base64Data },
          { requiresAuth: true }
        );

        await updateUser({ profileImage: saved?.profileImage || base64Data });
      } catch (err) {
        console.warn('Save profile image error:', err);
        Alert.alert('Error', 'Failed to save your profile photo. Please try again.');
      } finally {
        setIsUploadingImage(false);
      }
    },
    [user, updateUser]
  );

  const handlePickFromGallery = useCallback(async () => {
    setShowImageOptionsModal(false);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permission Required',
          'Gallery permission is needed to choose a profile picture.'
        );
        return;
      }

      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const avatar = await toAvatarBase64(res.assets[0]);
        if (avatar) {
          await handleSaveProfileImage(avatar);
        }
      }
    } catch (err) {
      console.warn('Gallery pick error:', err);
      Alert.alert('Error', 'Unable to pick image. Please try again.');
    }
  }, [handleSaveProfileImage]);

  const handleTakePhoto = useCallback(async () => {
    setShowImageOptionsModal(false);
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permission Required',
          'Camera permission is needed to take a profile picture.'
        );
        return;
      }

      const res = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const avatar = await toAvatarBase64(res.assets[0]);
        if (avatar) {
          await handleSaveProfileImage(avatar);
        }
      }
    } catch (err) {
      console.warn('Camera error:', err);
      Alert.alert('Error', 'Unable to take photo. Please try again.');
    }
  }, [handleSaveProfileImage]);

  const handleRemovePhoto = useCallback(() => {
    setShowImageOptionsModal(false);
    Alert.alert(
      'Remove Photo',
      'Are you sure you want to remove your profile photo?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            const userPhone = user?.mobileNumber || user?.id;
            if (!userPhone) return;
            setIsUploadingImage(true);
            try {
              await apiClient.put(
                `${USER_ENDPOINTS.UPDATE_USER}/${encodeURIComponent(userPhone)}`,
                // Empty string = remove (null means "unchanged" to the server).
                { number: userPhone, profileImage: '' },
                { requiresAuth: true }
              );
              await updateUser({ profileImage: undefined, avatar: undefined });
            } catch (err) {
              console.warn('Remove image error:', err);
              Alert.alert('Error', 'Failed to remove profile photo.');
            } finally {
              setIsUploadingImage(false);
            }
          },
        },
      ]
    );
  }, [user, updateUser]);

  const handleSelectTheme = useCallback(
    async (mode: ThemeMode) => {
      await setThemeMode(mode);
      setShowThemeModal(false);
    },
    [setThemeMode]
  );

  const handleLogout = useCallback(() => {
    Alert.alert(
      'Log Out',
      'Are you sure you want to log out of your account?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: async () => {
            try {
              await logout();
              router.replace('/(auth)/login');
            } catch {
              Alert.alert('Error', 'Failed to log out. Please try again.');
            }
          },
        },
      ],
      { cancelable: true }
    );
  }, [logout, router]);

  const handleOpenBlockedModal = useCallback(async () => {
    setShowBlockedModal(true);
    setIsLoadingBlocked(true);
    try {
      const users = await connectionApi.getBlockedUsers();
      setBlockedUsers(users);
    } catch {
      setBlockedUsers([]);
    } finally {
      setIsLoadingBlocked(false);
    }
  }, []);

  const [unblockTarget, setUnblockTarget] = useState<BackendUserDto | null>(null);

  const handleUnblockFromProfile = useCallback((targetUser: BackendUserDto) => {
    setUnblockTarget(targetUser);
  }, []);

  const confirmUnblockFromProfile = useCallback(async () => {
    const targetUser = unblockTarget;
    setUnblockTarget(null);
    if (!targetUser) return;
    const num = targetUser.number;
    // Optimistic: the contact leaves the blocked list immediately and comes back if the
    // server refuses.
    setBlockedUsers((prev) => prev.filter((u) => u.number !== num));
    try {
      await connectionApi.unblockUser(num);
    } catch (err: any) {
      setBlockedUsers((prev) =>
        prev.some((u) => u.number === num) ? prev : [targetUser, ...prev]
      );
      Alert.alert('Error', err?.message || 'Failed to unblock. Please try again.');
    }
  }, [unblockTarget]);

  if (isLoading) {
    return <LoadingView message="Loading profile..." />;
  }

  if (!user) {
    return (
      <View style={styles.container}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={[styles.navBar, { paddingTop: insets.top }]}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={handleBack}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={20} color={isDark ? '#F5F6FC' : '#1F2440'} />
          </TouchableOpacity>
          <Text style={styles.navTitle}>Profile</Text>
          <View style={styles.navRightSpacer} />
        </View>
        <ErrorView
          message="Unable to load profile data."
          onRetry={handleBack}
          retryText="Return to Chats"
        />
      </View>
    );
  }

  const initials = getInitials(user.name);

  /** Soft tinted background for a coloured icon, in light and dark mode. */
  const tint = (hex: string, lightBg: string) => (isDark ? `${hex}24` : lightBg);

  type Tile = {
    key: string;
    icon: React.ComponentProps<typeof Ionicons>['name'];
    color: string;
    lightBg: string;
    title: string;
    subtitle: string;
    onPress: () => void;
  };

  const tiles: Tile[] = [
    {
      key: 'new-group',
      icon: 'people',
      color: '#5465F0',
      lightBg: '#EEF0FE',
      title: 'New Group',
      subtitle: 'Chat with many people',
      onPress: () => router.push('/(main)/groups/new' as any),
    },
    {
      key: 'my-qr',
      icon: 'qr-code',
      color: '#8B5CF6',
      lightBg: '#F3EEFE',
      title: 'My QR Code',
      subtitle: 'Share to connect fast',
      onPress: () => router.push('/(main)/my-qr' as any),
    },
  ];

  type MenuRow = Tile & { trailing?: string };

  const accountActions: MenuRow[] = [
    {
      key: 'edit-name',
      icon: 'person',
      color: '#0EA5E9',
      lightBg: '#E6F6FD',
      title: 'Edit Name',
      subtitle: user.name || 'Add your name',
      onPress: handleOpenEditName,
    },
    {
      key: 'appearance',
      icon: isDark ? 'moon' : 'sunny',
      color: '#F59E0B',
      lightBg: '#FEF5E6',
      title: 'Appearance',
      subtitle: 'Light or dark theme',
      trailing: themeMode === 'dark' ? 'Dark' : 'Light',
      onPress: () => setShowThemeModal(true),
    },
    {
      key: 'blocked',
      icon: 'ban',
      color: '#EF4444',
      lightBg: '#FDECEC',
      title: 'Blocked Contacts',
      subtitle: 'View and unblock contacts',
      onPress: handleOpenBlockedModal,
    },
  ];

  const renderMenuRow = (item: MenuRow, isLast: boolean) => (
    <React.Fragment key={item.key}>
      <PressableScale
        style={styles.menuItem}
        onPress={item.onPress}
        accessibilityRole="button"
        accessibilityLabel={item.title}
      >
        <View style={[styles.menuIconContainer, { backgroundColor: tint(item.color, item.lightBg) }]}>
          <Ionicons name={item.icon} size={19} color={item.color} />
        </View>
        <View style={styles.menuContent}>
          <Text style={styles.menuTitle}>{item.title}</Text>
          <Text style={styles.menuSubtitle} numberOfLines={1}>
            {item.subtitle}
          </Text>
        </View>
        {item.trailing && (
          <View style={styles.trailingBadge}>
            <Text style={styles.trailingBadgeText}>{item.trailing}</Text>
          </View>
        )}
        <Ionicons name="chevron-forward" size={17} color={chevronColor} />
      </PressableScale>
      {!isLast && <View style={styles.menuDivider} />}
    </React.Fragment>
  );

  return (
    <View style={styles.container}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {/* Seamless Organic Watercolor Background */}
      <AtmosphericBackground />

      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: isTab ? insets.top + 12 : 4,
            // Clears the floating bottom tab bar (~70px) without leaving a large dead gap.
            paddingBottom: isTab ? insets.bottom + 84 : insets.bottom + 20,
          },
        ]}
        showsVerticalScrollIndicator={false}
        // Only scroll when the content is genuinely taller than the screen (small phones).
        scrollEnabled={contentHeight > viewportHeight + 1}
        bounces={false}
        overScrollMode="never"
        onLayout={(e) => setViewportHeight(e.nativeEvent.layout.height)}
        onContentSizeChange={(_, h) => setContentHeight(h)}
      >
        {/* Back navigation bar when pushed as a stack screen */}
        {!isTab && (
          <View style={[styles.navBar, { paddingTop: insets.top }]}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={handleBack}
              activeOpacity={0.7}
            >
              <Ionicons name="arrow-back" size={20} color={isDark ? '#F5F6FC' : '#1F2440'} />
            </TouchableOpacity>
            <Text style={styles.navTitle}>Profile</Text>
            <View style={styles.navRightSpacer} />
          </View>
        )}

        {isTab && <Text style={styles.screenTitle}>Profile</Text>}

        {/* 1. Profile hero card */}
        <LinearGradient
          colors={isDark ? ['#2F3AA8', '#4B36A6'] : ['#5465F0', '#7C6CF2']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroCard}
        >
          {/* Decorative soft circles */}
          <View style={[styles.heroBlob, styles.heroBlobLarge]} pointerEvents="none" />
          <View style={[styles.heroBlob, styles.heroBlobSmall]} pointerEvents="none" />

          <View style={styles.heroRow}>
            <View style={styles.avatarWrapper}>
              <PressableScale
                style={styles.avatarCircle}
                onPress={() => setShowImageOptionsModal(true)}
                accessibilityRole="button"
                accessibilityLabel="Change profile picture"
              >
                {profileImageUri ? (
                  <Image source={{ uri: profileImageUri }} style={styles.avatarImage} />
                ) : (
                  <Text style={styles.avatarInitials}>{initials}</Text>
                )}
                {isUploadingImage && (
                  <View style={styles.avatarLoadingOverlay}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  </View>
                )}
              </PressableScale>
              <PressableScale
                style={styles.cameraBadge}
                onPress={() => setShowImageOptionsModal(true)}
                accessibilityRole="button"
                accessibilityLabel="Update photo"
              >
                <Ionicons name="camera" size={12} color={isDark ? '#3B45B5' : '#5465F0'} />
              </PressableScale>
            </View>

            <View style={styles.heroInfo}>
              <Text style={styles.userName} numberOfLines={1}>
                {user.name || 'Vasavi Varma'}
              </Text>
              {!!user.mobileNumber && (
                <Text style={styles.userPhone} numberOfLines={1}>
                  {formatDisplayPhone(user.mobileNumber)}
                </Text>
              )}
              <View style={styles.heroChip}>
                <Ionicons name="shield-checkmark" size={12} color="#FFFFFF" />
                <Text style={styles.heroChipText}>End-to-end encrypted</Text>
              </View>
            </View>

          </View>
        </LinearGradient>

        {/* 2. Quick action tiles */}
        <View style={styles.tilesRow}>
          {tiles.map((t) => (
            <PressableScale
              key={t.key}
              style={styles.tile}
              onPress={t.onPress}
              accessibilityRole="button"
              accessibilityLabel={t.title}
            >
              <View style={[styles.tileIcon, { backgroundColor: tint(t.color, t.lightBg) }]}>
                <Ionicons name={t.icon} size={22} color={t.color} />
              </View>
              <Text style={styles.tileTitle}>{t.title}</Text>
              <Text style={styles.tileSubtitle} numberOfLines={1}>
                {t.subtitle}
              </Text>
            </PressableScale>
          ))}
        </View>

        {/* 3. Account */}
        <Text style={styles.sectionLabel}>Account</Text>
        <View style={styles.card}>
          {accountActions.map((item, index) => renderMenuRow(item, index === accountActions.length - 1))}
        </View>

        {/* 4. Log Out */}
        <PressableScale
          style={styles.logoutCard}
          onPress={handleLogout}
          accessibilityRole="button"
          accessibilityLabel="Log Out"
        >
          <View style={styles.logoutIconContainer}>
            <Ionicons name="log-out-outline" size={20} color={isDark ? '#F87171' : '#DC2626'} />
          </View>
          <Text style={styles.logoutText}>Log Out</Text>
          <Ionicons name="chevron-forward" size={17} color={isDark ? '#F87171' : '#DC2626'} />
        </PressableScale>

        {/* 5. Footer */}
        <View style={styles.footerContainer}>
          <Ionicons name="chatbubbles-outline" size={12} color={isDark ? '#5F6688' : '#9AA0BD'} />
          <Text style={styles.footerText}>ChatApp v1.0.0</Text>
        </View>
      </ScrollView>

      {/* Theme Selector Modal */}
      <Modal
        visible={showThemeModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowThemeModal(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowThemeModal(false)}
        >
          <Pressable
            style={styles.modalContainer}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Choose Theme</Text>
              <Text style={styles.modalSubtitle}>
                Select your preferred in-app appearance
              </Text>
            </View>

            <View style={styles.themeOptionList}>
              <TouchableOpacity
                style={[
                  styles.themeOption,
                  themeMode === 'light' && styles.themeOptionSelected,
                ]}
                onPress={() => handleSelectTheme('light')}
                activeOpacity={0.7}
              >
                <Ionicons name="sunny-outline" size={24} color="#F59E0B" style={{ marginRight: 12 }} />
                <View style={styles.themeOptionContent}>
                  <Text style={styles.themeOptionLabel}>Light Theme</Text>
                  <Text style={styles.themeOptionDesc}>Clean, crisp, and bright</Text>
                </View>
                <View
                  style={[
                    styles.radioCircle,
                    themeMode === 'light' && styles.radioCircleSelected,
                  ]}
                >
                  {themeMode === 'light' && (
                    <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                  )}
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.themeOption,
                  themeMode === 'dark' && styles.themeOptionSelected,
                ]}
                onPress={() => handleSelectTheme('dark')}
                activeOpacity={0.7}
              >
                <Ionicons name="moon-outline" size={24} color="#6A66EE" style={{ marginRight: 12 }} />
                <View style={styles.themeOptionContent}>
                  <Text style={styles.themeOptionLabel}>Dark Theme</Text>
                  <Text style={styles.themeOptionDesc}>
                    Deep navy tone, easier on the eyes
                  </Text>
                </View>
                <View
                  style={[
                    styles.radioCircle,
                    themeMode === 'dark' && styles.radioCircleSelected,
                  ]}
                >
                  {themeMode === 'dark' && (
                    <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                  )}
                </View>
              </TouchableOpacity>
            </View>

            <AppButton
              title="Done"
              variant="secondary"
              size="medium"
              onPress={() => setShowThemeModal(false)}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Edit Name Modal */}
      <Modal
        visible={showEditNameModal}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isSavingName) setShowEditNameModal(false);
        }}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable
            style={styles.modalOverlay}
            onPress={() => {
              if (!isSavingName) setShowEditNameModal(false);
            }}
          >
            <Pressable
              style={styles.editModalContainer}
              onPress={(e) => e.stopPropagation()}
            >
              <View style={styles.editModalIconBadge}>
                <Ionicons name="pencil" size={24} color={iconColor} />
              </View>

              <Text style={styles.editModalTitle}>Edit Your Name</Text>
              <Text style={styles.editModalSubtitle}>
                Enter your name to update how you appear across chats and contacts.
              </Text>

              <View
                style={[
                  styles.editModalInputWrapper,
                  isInputFocused && styles.editModalInputWrapperFocused,
                  Boolean(nameError) && { borderColor: '#EF4444' },
                ]}
              >
                <Ionicons
                  name="person-outline"
                  size={18}
                  color={isInputFocused ? iconColor : (isDark ? '#7C83A6' : '#9AA0BD')}
                />
                <TextInput
                  style={styles.editModalInput}
                  value={editName}
                  onChangeText={(text) => {
                    setEditName(text);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="Enter full name"
                  placeholderTextColor={isDark ? '#7C83A6' : '#9AA0BD'}
                  autoFocus
                  maxLength={50}
                  onFocus={() => setIsInputFocused(true)}
                  onBlur={() => setIsInputFocused(false)}
                  onSubmitEditing={handleSaveName}
                  returnKeyType="done"
                />
              </View>

              {nameError && (
                <Text style={styles.editModalErrorText}>{nameError}</Text>
              )}

              <View style={styles.editModalButtonsRow}>
                <TouchableOpacity
                  style={styles.editModalCancelBtn}
                  onPress={() => setShowEditNameModal(false)}
                  disabled={isSavingName}
                >
                  <Text style={styles.editModalCancelText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.editModalSaveBtn}
                  onPress={handleSaveName}
                  disabled={isSavingName}
                >
                  {isSavingName ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.editModalSaveText}>Save</Text>
                  )}
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Profile photo bottom sheet: compact, chat-app style */}
      <BottomSheet
        visible={showImageOptionsModal}
        onClose={() => setShowImageOptionsModal(false)}
        title="Profile photo"
        headerAlign="left"
        showCancel={false}
        headerRight={
          profileImageUri ? (
            <PressableScale
              style={styles.photoSheetRemove}
              onPress={handleRemovePhoto}
              accessibilityRole="button"
              accessibilityLabel="Remove photo"
            >
              <Ionicons name="trash-outline" size={20} color="#EF4444" />
            </PressableScale>
          ) : null
        }
      >
        <View style={styles.photoActionsRow}>
          {[
            { key: 'camera', label: 'Camera', icon: 'camera' as const, onPress: handleTakePhoto },
            { key: 'gallery', label: 'Gallery', icon: 'image' as const, onPress: handlePickFromGallery },
          ].map((action) => (
            <PressableScale
              key={action.key}
              style={styles.photoAction}
              onPress={action.onPress}
              accessibilityRole="button"
              accessibilityLabel={action.label}
            >
              <View style={styles.photoActionIcon}>
                <Ionicons name={action.icon} size={22} color={theme.colors.primary} />
              </View>
              <Text style={styles.photoActionLabel}>{action.label}</Text>
            </PressableScale>
          ))}
        </View>
      </BottomSheet>

      {/* Blocked Users Modal */}
      <Modal
        visible={showBlockedModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowBlockedModal(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowBlockedModal(false)}
        >
          <Pressable
            style={[styles.modalContainer, { maxHeight: '75%' }]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Blocked Contacts</Text>
              <Text style={styles.modalSubtitle}>
                Unblock contacts to resume messaging
              </Text>
            </View>

            {isLoadingBlocked ? (
              <View style={{ paddingVertical: 30, alignItems: 'center' }}>
                <ActivityIndicator size="small" color="#5465F0" />
              </View>
            ) : blockedUsers.length === 0 ? (
              <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={36}
                  color={isDark ? '#7C83A6' : '#9AA0BD'}
                  style={{ marginBottom: 8 }}
                />
                <Text
                  style={{
                    fontSize: 14,
                    color: isDark ? '#A6ACC8' : '#646B8C',
                    textAlign: 'center',
                  }}
                >
                  No blocked contacts
                </Text>
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 280, marginBottom: 16 }}>
                {blockedUsers.map((bu) => (
                  <View
                    key={bu.number}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 10,
                      borderBottomWidth: 1,
                      borderBottomColor: isDark ? '#272D46' : '#EEF0F8',
                    }}
                  >
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text
                        style={{
                          fontSize: 15,
                          fontWeight: '700',
                          color: isDark ? '#F5F6FC' : '#1F2440',
                        }}
                      >
                        {bu.name || 'Unknown Contact'}
                      </Text>
                      <Text
                        style={{
                          fontSize: 12.5,
                          color: isDark ? '#A6ACC8' : '#646B8C',
                        }}
                      >
                        {formatDisplayPhone(bu.number)}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => handleUnblockFromProfile(bu)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                        borderRadius: 10,
                        backgroundColor: isDark ? '#2A2F4F' : '#EEF0FE',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '700',
                          color: '#5465F0',
                        }}
                      >
                        Unblock
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            )}

            <AppButton
              title="Close"
              variant="secondary"
              size="medium"
              onPress={() => setShowBlockedModal(false)}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <ConfirmDialog
        visible={unblockTarget !== null}
        icon="lock-open-outline"
        title={`Unblock ${unblockTarget?.name || 'contact'}?`}
        message="They'll be able to message and call you again."
        confirmText="Unblock"
        onConfirm={confirmUnblockFromProfile}
        onCancel={() => setUnblockTarget(null)}
      />
    </View>
  );
};
