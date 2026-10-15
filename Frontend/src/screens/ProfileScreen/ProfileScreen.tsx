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
import { useAuth } from '@/context/AuthContext';
import {
  AppButton,
  LoadingView,
  ErrorView,
  ServerConfigModal,
} from '@/components/common';
import { serverConfigService } from '@/services/config/serverConfigService';
import { apiClient } from '@/services/api/apiClient';
import { USER_ENDPOINTS } from '@/config/api';
import { ThemeMode, useTheme, useThemedStyles } from '@/theme';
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

export const ProfileScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isLoading, logout, updateUser } = useAuth();
  const { themeMode, setThemeMode } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showServerModal, setShowServerModal] = useState(false);
  const [serverUrl, setServerUrl] = useState(() => serverConfigService.getBaseUrl());

  // Edit Name Popup Modal State
  const [showEditNameModal, setShowEditNameModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [isSavingName, setIsSavingName] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);

  // Profile Image Edit & Modal State
  const [showImageOptionsModal, setShowImageOptionsModal] = useState(false);
  const [isUploadingImage, setIsUploadingImage] = useState(false);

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

  const handlePrivacyPress = useCallback(() => {
    Alert.alert('Privacy', 'End-to-end messaging privacy is active for all 1-to-1 chats.');
  }, []);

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

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Top Curved Blue Header Area */}
        <View style={[styles.headerContainer, { paddingTop: insets.top }]}>
          {/* Organic background curve highlights */}
          <View style={styles.headerBackgroundWave1} />
          <View style={styles.headerBackgroundWave2} />
          <View style={styles.headerBottomCurve} />

          {/* Navigation Bar */}
          <View style={styles.navBar}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={handleBack}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Back"
            >
              <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            </TouchableOpacity>

            <Text style={styles.navTitle}>Profile</Text>

            <View style={styles.navRightSpacer} />
          </View>

          {/* Centered Avatar with Camera Badge & Edit Name Badge */}
          <View style={styles.avatarRow}>
            <View style={styles.avatarWrapper}>
              <TouchableOpacity
                style={styles.avatarCircle}
                onPress={() => setShowImageOptionsModal(true)}
                activeOpacity={0.85}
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
              </TouchableOpacity>

              {/* Camera Badge to change photo */}
              <TouchableOpacity
                style={styles.cameraBadge}
                onPress={() => setShowImageOptionsModal(true)}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Change profile photo"
              >
                <Ionicons name="camera" size={15} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* User Info (Name & Mobile Number) */}
        <View style={styles.userInfoSection}>
          <Text style={styles.userName}>{user.name}</Text>
          <Text style={styles.userPhone}>{formattedPhone}</Text>
        </View>


        {/* Unified Rounded Preferences Card */}
        <View style={styles.card}>
          {/* 1. Appearance */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => setShowThemeModal(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Appearance"
          >
            <View style={styles.menuIconContainer}>
              <Ionicons name="person-outline" size={20} color="#0284C7" />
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
                  {themeMode === 'dark' ? '🌙 Dark' : '☀️ Light'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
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
              <Ionicons name="notifications-outline" size={20} color="#0284C7" />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>Notifications</Text>
              <Text style={styles.menuSubtitle}>Sound, alerts & vibration</Text>
            </View>
            <View style={styles.menuTrailing}>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
            </View>
          </TouchableOpacity>

          {/* 3. Privacy */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={handlePrivacyPress}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Privacy"
          >
            <View style={styles.menuIconContainer}>
              <Ionicons name="shield-outline" size={20} color="#0284C7" />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>Privacy</Text>
              <Text style={styles.menuSubtitle}>Blocked contacts & permissions</Text>
            </View>
            <View style={styles.menuTrailing}>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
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
              <Ionicons name="pencil-outline" size={20} color="#0284C7" />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>Edit Name</Text>
              <Text style={styles.menuSubtitle}>
                {user.name || 'Set your display name'}
              </Text>
            </View>
            <View style={styles.menuTrailing}>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
            </View>
          </TouchableOpacity>

          {/* 5. Server Configuration */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => setShowServerModal(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Server Configuration"
          >
            <View style={styles.menuIconContainer}>
              <Ionicons name="server-outline" size={20} color="#0284C7" />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>Server Configuration</Text>
              <Text style={styles.menuSubtitle} numberOfLines={1}>
                {serverUrl}
              </Text>
            </View>
            <View style={styles.menuTrailing}>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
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
              <Ionicons name="settings-outline" size={20} color="#0284C7" />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>Settings</Text>
              <Text style={styles.menuSubtitle}>Chat preferences & data</Text>
            </View>
            <View style={styles.menuTrailing}>
              <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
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
      </ScrollView>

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
                <Text style={styles.themeOptionEmoji}>☀️</Text>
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
                <Text style={styles.themeOptionEmoji}>🌙</Text>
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
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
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
                <Ionicons name="pencil" size={24} color="#0284C7" />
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
                  color={isInputFocused ? '#0284C7' : '#94A3B8'}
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

      {/* Photo Options Modal */}
      <Modal
        visible={showImageOptionsModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowImageOptionsModal(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowImageOptionsModal(false)}
        >
          <Pressable
            style={styles.modalContainer}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Profile Photo</Text>
              <Text style={styles.modalSubtitle}>
                Choose an option to update your profile photo
              </Text>
            </View>

            <TouchableOpacity
              style={styles.photoOptionItem}
              onPress={handlePickFromGallery}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Choose photo from gallery"
            >
              <Ionicons
                name="images-outline"
                size={22}
                color="#0284C7"
                style={styles.photoOptionIcon}
              />
              <Text style={styles.photoOptionText}>Choose from Gallery</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.photoOptionItem}
              onPress={handleTakePhoto}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Take photo with camera"
            >
              <Ionicons
                name="camera-outline"
                size={22}
                color="#0284C7"
                style={styles.photoOptionIcon}
              />
              <Text style={styles.photoOptionText}>Take Photo</Text>
            </TouchableOpacity>

            {Boolean(profileImageUri) && (
              <TouchableOpacity
                style={styles.photoOptionItem}
                onPress={handleRemovePhoto}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Remove profile photo"
              >
                <Ionicons
                  name="trash-outline"
                  size={22}
                  color="#EF4444"
                  style={styles.photoOptionIcon}
                />
                <Text
                  style={[
                    styles.photoOptionText,
                    styles.photoOptionDestructiveText,
                  ]}
                >
                  Remove Photo
                </Text>
              </TouchableOpacity>
            )}

            <AppButton
              title="Cancel"
              variant="secondary"
              size="medium"
              onPress={() => setShowImageOptionsModal(false)}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Backend Server Configuration Modal */}
      <ServerConfigModal
        visible={showServerModal}
        onClose={() => setShowServerModal(false)}
        onServerChanged={(newUrl) => setServerUrl(newUrl)}
      />
    </View>
  );
};
