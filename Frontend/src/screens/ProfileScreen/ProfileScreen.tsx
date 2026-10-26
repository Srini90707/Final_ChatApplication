import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Alert,
  Modal,
  TouchableOpacity,
  Pressable,
  Image,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
} from 'react-native-reanimated';
import { useAuth } from '@/context/AuthContext';
import {
  AppButton,
  BottomSheet,
  LoadingView,
  ErrorView,
} from '@/components/common';
import { ProfileHeader } from '@/components/profile';
import { apiClient } from '@/services/api/apiClient';
import { connectionApi } from '@/services/connection/connectionApi';
import { USER_ENDPOINTS } from '@/config/api';
import { ThemeMode, useTheme, useThemedStyles } from '@/theme';
import { BackendUserDto } from '@/types/auth';
import { formatDisplayPhone } from '@/utils/phoneUtils';
import { createStyles } from './ProfileScreen.styles';

const getInitials = (name?: string | null): string => {
  if (!name || !name.trim()) return 'NS';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].substring(0, 2).toUpperCase();
};

export interface ProfileScreenProps {
  isTab?: boolean;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({ isTab = false }) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isLoading, logout, updateUser } = useAuth();
  const { theme, themeMode, setThemeMode } = useTheme();
  const styles = useThemedStyles(createStyles);
  const iconColor = theme.isDark ? '#38BDF8' : '#0284C7';
  const chevronColor = theme.isDark ? '#64748B' : '#94A3B8';
  const [showThemeModal, setShowThemeModal] = useState(false);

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
  const [unblockingIds, setUnblockingIds] = useState<Record<string, boolean>>({});

  // Retrieve latest profile details (including profileImage) from the database on mount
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
        }>(`${USER_ENDPOINTS.GET_USER_BY_NUMBER}/${encodeURIComponent(userPhone)}`);

        if (remoteUser && (remoteUser.name !== user.name || remoteUser.profileImage !== user.profileImage)) {
          await updateUser({
            name: remoteUser.name || user.name,
            profileImage: remoteUser.profileImage,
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
      return user.profileImage.startsWith('data:')
        ? user.profileImage
        : `data:image/jpeg;base64,${user.profileImage}`;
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
        await apiClient.put(
          `${USER_ENDPOINTS.UPDATE_USER}/${encodeURIComponent(userPhone)}`,
          { number: userPhone, profileImage: base64Data },
          { requiresAuth: true }
        );

        await updateUser({ profileImage: base64Data });
      } catch (err) {
        console.warn('Save profile image error:', err);
        Alert.alert('Error', 'Failed to save profile image in database.');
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
        quality: 0.6,
        base64: true,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        if (asset.base64) {
          await handleSaveProfileImage(asset.base64);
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
        quality: 0.6,
        base64: true,
      });

      if (!res.canceled && res.assets && res.assets.length > 0) {
        const asset = res.assets[0];
        if (asset.base64) {
          await handleSaveProfileImage(asset.base64);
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
                { number: userPhone, profileImage: null },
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

  const handleNotificationPress = useCallback(() => {
    Alert.alert('Notifications', 'Push notification preferences can be configured in your system settings.');
  }, []);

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

  const handleUnblockFromProfile = useCallback((targetUser: BackendUserDto) => {
    Alert.alert(
      'Unblock Contact',
      `Are you sure you want to unblock ${targetUser.name || 'this contact'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unblock',
          style: 'default',
          onPress: async () => {
            const num = targetUser.number;
            setUnblockingIds((prev) => ({ ...prev, [num]: true }));
            try {
              await connectionApi.unblockUser(num);
              setBlockedUsers((prev) => prev.filter((u) => u.number !== num));
              Alert.alert('Unblocked', `${targetUser.name || 'Contact'} has been unblocked.`);
            } catch (err: any) {
              const msg = err?.message || 'Failed to unblock. Please try again.';
              Alert.alert('Error', msg);
            } finally {
              setUnblockingIds((prev) => ({ ...prev, [num]: false }));
            }
          },
        },
      ]
    );
  }, []);

  const handlePrivacyPress = useCallback(() => {
    handleOpenBlockedModal();
  }, [handleOpenBlockedModal]);

  const handleSettingsPress = useCallback(() => {
    Alert.alert('Settings', 'Chat backup and data management are automatically synced.');
  }, []);

  if (isLoading) {
    return <LoadingView message="Loading profile..." />;
  }

  if (!user) {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        <View style={[styles.headerContainer, { paddingTop: insets.top }]}>
          <View style={styles.navBar}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={handleBack}
              activeOpacity={0.7}
            >
              <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.navTitle}>Profile</Text>
            <View style={styles.navRightSpacer} />
          </View>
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
  const formattedPhone = formatDisplayPhone(user.mobileNumber);

  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <Animated.ScrollView
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.scrollContent, isTab && { paddingBottom: 110 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Modern Gradient Hero with 96px Avatar & Parallax Stretch */}
        <ProfileHeader
          name={user.name}
          phone={user.mobileNumber}
          about={user.about || 'Available'}
          profileImageUri={profileImageUri}
          initials={initials}
          isUploadingImage={isUploadingImage}
          isTab={isTab}
          onBack={handleBack}
          onAvatarPress={() => setShowImageOptionsModal(true)}
          onEditProfilePress={handleOpenEditName}
          onEditAboutPress={handleOpenEditName}
          onSettingsPress={handleSettingsPress}
          scrollY={scrollY}
        />

        {/* Quick Action: New Group */}
        <TouchableOpacity
          style={styles.newGroupCard}
          onPress={() => router.push('/(main)/groups/new' as any)}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="New Group"
        >
          <View style={styles.newGroupIconContainer}>
            <Ionicons name="people" size={22} color={theme.isDark ? '#38BDF8' : '#2563EB'} />
          </View>
          <View style={styles.newGroupContent}>
            <Text style={styles.newGroupTitle}>New Group</Text>
            <Text style={styles.newGroupSubtitle}>Create group with accepted contacts</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={chevronColor} />
        </TouchableOpacity>

        {/* Unified Rounded Preferences Card */}
        <View style={styles.card}>
          {/* 0. My QR Code */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => router.push('/(main)/my-qr' as any)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="My QR Code"
          >
            <View style={styles.menuIconContainer}>
              <Ionicons name="qr-code-outline" size={20} color={iconColor} />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>My QR Code</Text>
              <Text style={styles.menuSubtitle}>Share or scan to connect instantly</Text>
            </View>
            <View style={styles.menuTrailing}>
              <Ionicons name="chevron-forward" size={18} color={chevronColor} />
            </View>
          </TouchableOpacity>

          {/* 1. Appearance */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => setShowThemeModal(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Appearance"
          >
            <View style={styles.menuIconContainer}>
              <Ionicons name="person-outline" size={20} color={iconColor} />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>Appearance</Text>
              <Text style={styles.menuSubtitle}>
                {themeMode === 'dark' ? 'Dark theme active' : 'Light theme active'}
              </Text>
            </View>
            <View style={styles.menuTrailing}>
              <View style={styles.appearanceBadgeContainer}>
                <Text style={styles.appearanceBadge}>
                  {themeMode === 'dark' ? 'Dark' : 'Light'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={chevronColor} />
            </View>
          </TouchableOpacity>

          {/* 2. Notifications */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={handleNotificationPress}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
          >
            <View style={styles.menuIconContainer}>
              <Ionicons name="notifications-outline" size={20} color={iconColor} />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>Notifications</Text>
              <Text style={styles.menuSubtitle}>Sound, alerts & vibration</Text>
            </View>
            <View style={styles.menuTrailing}>
              <Ionicons name="chevron-forward" size={18} color={chevronColor} />
            </View>
          </TouchableOpacity>

          {/* 3. Blocked Contacts */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={handleOpenBlockedModal}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Blocked Contacts"
          >
            <View style={styles.menuIconContainer}>
              <Ionicons name="ban-outline" size={20} color={iconColor} />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>Blocked Contacts</Text>
              <Text style={styles.menuSubtitle}>View and unblock contacts</Text>
            </View>
            <View style={styles.menuTrailing}>
              <Ionicons name="chevron-forward" size={18} color={chevronColor} />
            </View>
          </TouchableOpacity>

          {/* 4. Edit Profile / Name (Moved below Privacy) */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={handleOpenEditName}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Edit Profile Name"
          >
            <View style={styles.menuIconContainer}>
              <Ionicons name="pencil-outline" size={20} color={iconColor} />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>Edit Name</Text>
              <Text style={styles.menuSubtitle}>
                {user.name || 'Set your display name'}
              </Text>
            </View>
            <View style={styles.menuTrailing}>
              <Ionicons name="chevron-forward" size={18} color={chevronColor} />
            </View>
          </TouchableOpacity>

          {/* 5. Settings */}
          <TouchableOpacity
            style={[styles.menuItem, styles.menuItemLast]}
            onPress={handleSettingsPress}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Settings"
          >
            <View style={styles.menuIconContainer}>
              <Ionicons name="settings-outline" size={20} color={iconColor} />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>Settings</Text>
              <Text style={styles.menuSubtitle}>Chat preferences & data</Text>
            </View>
            <View style={styles.menuTrailing}>
              <Ionicons name="chevron-forward" size={18} color={chevronColor} />
            </View>
          </TouchableOpacity>
        </View>

        {/* Log Out Card */}
        <TouchableOpacity
          style={styles.logoutCard}
          onPress={handleLogout}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Log out of account"
        >
          <View style={styles.logoutIconContainer}>
            <Ionicons name="log-out-outline" size={20} color="#EF4444" />
          </View>
          <Text style={styles.logoutText}>Log Out</Text>
          <Ionicons name="chevron-forward" size={20} color="#EF4444" />
        </TouchableOpacity>

        {/* Footer */}
        <View style={styles.footerContainer}>
          <Ionicons name="shield-checkmark-outline" size={14} color="#64748B" />
          <Text style={styles.footerText}>ChatApp v1.0.0 • Secure & Encrypted</Text>
        </View>

        {/* Soft bottom background accent circles */}
        <View style={styles.bottomDecorLeft} pointerEvents="none" />
        <View style={styles.bottomDecorRight} pointerEvents="none" />
      </Animated.ScrollView>

      {/* In-App Theme Selector Modal */}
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
              {/* Light Option */}
              <TouchableOpacity
                style={[
                  styles.themeOption,
                  themeMode === 'light' && styles.themeOptionSelected,
                ]}
                onPress={() => handleSelectTheme('light')}
                activeOpacity={0.7}
                accessibilityRole="radio"
                accessibilityState={{ selected: themeMode === 'light' }}
                accessibilityLabel="Light theme: Clean and bright"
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

              {/* Dark Option */}
              <TouchableOpacity
                style={[
                  styles.themeOption,
                  themeMode === 'dark' && styles.themeOptionSelected,
                ]}
                onPress={() => handleSelectTheme('dark')}
                activeOpacity={0.7}
                accessibilityRole="radio"
                accessibilityState={{ selected: themeMode === 'dark' }}
                accessibilityLabel="Dark theme: Easier on the eyes"
              >
                <Ionicons name="moon-outline" size={24} color="#6366F1" style={{ marginRight: 12 }} />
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

      {/* Edit Name Popup Modal */}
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
              {/* Header Icon Badge */}
              <View style={styles.editModalIconBadge}>
                <Ionicons name="pencil" size={24} color={iconColor} />
              </View>

              {/* Title & Subtitle */}
              <Text style={styles.editModalTitle}>Edit Your Name</Text>
              <Text style={styles.editModalSubtitle}>
                Enter your name to update how you appear across chats and contacts.
              </Text>

              {/* Input Field with Focus Styling & Clear Button */}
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
                  color={isInputFocused ? iconColor : (theme.isDark ? '#64748B' : '#94A3B8')}
                  style={{ marginRight: 8 }}
                />
                <TextInput
                  style={styles.editModalInput}
                  value={editName}
                  onChangeText={(text) => {
                    setEditName(text);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="Enter your name"
                  placeholderTextColor="#94A3B8"
                  maxLength={50}
                  autoFocus
                  autoCapitalize="words"
                  returnKeyType="done"
                  onSubmitEditing={handleSaveName}
                  onFocus={() => setIsInputFocused(true)}
                  onBlur={() => setIsInputFocused(false)}
                  editable={!isSavingName}
                />
                {editName.length > 0 && !isSavingName && (
                  <TouchableOpacity
                    onPress={() => setEditName('')}
                    style={styles.editModalClearBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    accessibilityRole="button"
                    accessibilityLabel="Clear name text"
                  >
                    <Ionicons name="close-circle" size={18} color="#94A3B8" />
                  </TouchableOpacity>
                )}
              </View>

              {/* Inline Validation & Character Counter */}
              <View style={styles.editModalMetaRow}>
                {nameError ? (
                  <Text style={styles.editModalErrorText}>{nameError}</Text>
                ) : (
                  <View />
                )}
                <Text style={styles.editModalCharCount}>{editName.length}/50</Text>
              </View>

              {/* Action Buttons (Cancel / Save) */}
              <View style={styles.editModalActions}>
                <TouchableOpacity
                  style={styles.editModalCancelBtn}
                  onPress={() => setShowEditNameModal(false)}
                  disabled={isSavingName}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel editing name"
                >
                  <Text style={styles.editModalCancelText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.editModalSaveBtn,
                    (isSavingName || !editName.trim()) && styles.editModalSaveBtnDisabled,
                  ]}
                  onPress={handleSaveName}
                  disabled={isSavingName || !editName.trim()}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel="Save name"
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

      {/* Profile Photo Options Bottom Sheet */}
      <BottomSheet
        visible={showImageOptionsModal}
        onClose={() => setShowImageOptionsModal(false)}
        title="Profile Photo"
        subtitle="Choose an option to update your profile photo"
        options={[
          {
            label: 'Take Photo',
            icon: 'camera-outline',
            onPress: handleTakePhoto,
          },
          {
            label: 'Choose from Gallery',
            icon: 'images-outline',
            onPress: handlePickFromGallery,
          },
          ...(profileImageUri
            ? [
                {
                  label: 'Remove Photo',
                  icon: 'trash-outline' as const,
                  onPress: handleRemovePhoto,
                  destructive: true,
                },
              ]
            : []),
        ]}
      />

      {/* Blocked Contacts Modal */}
      <Modal
        visible={showBlockedModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowBlockedModal(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowBlockedModal(false)}
        >
          <Pressable
            style={[styles.blockedModalCard, { backgroundColor: theme.colors.surface }]}
            onPress={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <View style={styles.blockedModalHeader}>
              <View style={styles.blockedModalTitleRow}>
                <Ionicons name="ban" size={22} color="#EF4444" />
                <Text style={[styles.blockedModalTitle, { color: theme.colors.textPrimary }]}>
                  Blocked Contacts
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowBlockedModal(false)}
                style={styles.blockedModalCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={22} color={theme.colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Content */}
            {isLoadingBlocked ? (
              <View style={styles.blockedModalLoading}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
                <Text style={[styles.blockedModalEmptySubtitle, { color: theme.colors.textSecondary }]}>
                  Loading blocked contacts...
                </Text>
              </View>
            ) : blockedUsers.length === 0 ? (
              <View style={styles.blockedModalEmpty}>
                <Ionicons name="shield-checkmark-outline" size={48} color="#10B981" />
                <Text style={[styles.blockedModalEmptyTitle, { color: theme.colors.textPrimary }]}>
                  No Blocked Contacts
                </Text>
                <Text style={[styles.blockedModalEmptySubtitle, { color: theme.colors.textSecondary }]}>
                  Contacts you block will be listed here. You can unblock them anytime.
                </Text>
              </View>
            ) : (
              <ScrollView style={styles.blockedList} showsVerticalScrollIndicator={false}>
                {blockedUsers.map((bUser) => {
                  const isUnblocking = !!unblockingIds[bUser.number];
                  const avatarUri = bUser.profileImage
                    ? bUser.profileImage.startsWith('data:')
                      ? bUser.profileImage
                      : `data:image/jpeg;base64,${bUser.profileImage}`
                    : null;
                  return (
                    <View
                      key={bUser.number}
                      style={[
                        styles.blockedUserRow,
                        { borderBottomColor: theme.isDark ? '#334155' : '#F1F5F9' },
                      ]}
                    >
                      <View style={styles.blockedUserLeft}>
                        {avatarUri ? (
                          <Image source={{ uri: avatarUri }} style={styles.blockedUserAvatar} />
                        ) : (
                          <View style={styles.blockedUserAvatarPlaceholder}>
                            <Text style={styles.blockedUserAvatarInitials}>
                              {getInitials(bUser.name)}
                            </Text>
                          </View>
                        )}
                        <View style={styles.blockedUserInfo}>
                          <Text
                            style={[styles.blockedUserName, { color: theme.colors.textPrimary }]}
                            numberOfLines={1}
                          >
                            {bUser.name || 'User'}
                          </Text>
                          <Text
                            style={[
                              styles.blockedUserNumber,
                              { color: theme.colors.textSecondary },
                            ]}
                          >
                            {formatDisplayPhone(bUser.number)}
                          </Text>
                        </View>
                      </View>

                      <TouchableOpacity
                        style={styles.unblockActionBtn}
                        onPress={() => handleUnblockFromProfile(bUser)}
                        disabled={isUnblocking}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel={`Unblock ${bUser.name || 'contact'}`}
                      >
                        {isUnblocking ? (
                          <ActivityIndicator size="small" color="#10B981" />
                        ) : (
                          <Text style={styles.unblockActionBtnText}>Unblock</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};
