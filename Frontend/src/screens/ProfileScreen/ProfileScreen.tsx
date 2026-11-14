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
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Line } from 'react-native-svg';
import { useAuth } from '@/context/AuthContext';
import {
  AppButton,
  AtmosphericBackground,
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

const getInitials = (name?: string | null): string => {
  if (!name || !name.trim()) return 'VV';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return parts[0].substring(0, 2).toUpperCase();
};

const STATUS_PRESETS = [
  { label: 'Available', color: '#10B981' },
  { label: 'Busy', color: '#EF4444' },
  { label: 'At Work', color: '#3B82F6' },
  { label: 'In a Meeting', color: '#F59E0B' },
  { label: 'Sleeping', color: '#8B5CF6' },
  { label: 'Urgent calls only', color: '#EC4899' },
];

export interface ProfileScreenProps {
  isTab?: boolean;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({ isTab = false }) => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isLoading, logout, updateUser } = useAuth();
  const { theme, themeMode, setThemeMode } = useTheme();
  const styles = useThemedStyles(createStyles);
  const isDark = theme.isDark;

  const iconColor = '#1D68FD';
  const chevronColor = isDark ? '#64748B' : '#0F172A';

  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);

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

  const handleSelectStatus = useCallback(
    async (statusText: string) => {
      setShowStatusModal(false);
      try {
        const userPhone = user?.mobileNumber || user?.id;
        if (userPhone) {
          await apiClient.put(
            `${USER_ENDPOINTS.UPDATE_USER}/${encodeURIComponent(userPhone)}`,
            { number: userPhone, about: statusText },
            { requiresAuth: true }
          );
        }
        await updateUser({ about: statusText });
      } catch (err) {
        console.warn('Failed to update status:', err);
      }
    },
    [user, updateUser]
  );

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

  const handleSettingsPress = useCallback(() => {
    Alert.alert('Settings', 'Chat backup and data management are automatically synced.');
  }, []);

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
            <Ionicons name="arrow-back" size={20} color={isDark ? '#F8FAFC' : '#0F172A'} />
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
  const currentStatus = user.about || 'Available';

  return (
    <View style={styles.container}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {/* Seamless Organic Watercolor Background */}
      <AtmosphericBackground />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: isTab ? insets.top + 10 : 10,
            paddingBottom: isTab ? insets.bottom + 140 : 40,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Back navigation bar when pushed as a stack screen */}
        {!isTab && (
          <View style={[styles.navBar, { paddingTop: insets.top }]}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={handleBack}
              activeOpacity={0.7}
            >
              <Ionicons name="arrow-back" size={20} color={isDark ? '#F8FAFC' : '#0F172A'} />
            </TouchableOpacity>
            <Text style={styles.navTitle}>Profile</Text>
            <View style={styles.navRightSpacer} />
          </View>
        )}

        {/* 1. Centered Avatar Hero Section */}
        <View style={styles.avatarHeroSection}>
          <View style={styles.avatarWrapper}>
            <TouchableOpacity
              style={styles.avatarCircle}
              onPress={() => setShowImageOptionsModal(true)}
              activeOpacity={0.88}
              accessibilityRole="button"
              accessibilityLabel="Change profile picture"
            >
              {profileImageUri ? (
                <Image source={{ uri: profileImageUri }} style={styles.avatarImage} />
              ) : (
                <LinearGradient
                  colors={['#1D68FD', '#2563EB']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.avatarCircle}
                >
                  <Text style={styles.avatarInitials}>{initials}</Text>
                </LinearGradient>
              )}

              {isUploadingImage && (
                <View style={styles.avatarLoadingOverlay}>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                </View>
              )}
            </TouchableOpacity>

            {/* Attached Camera Badge */}
            <TouchableOpacity
              style={styles.cameraBadge}
              onPress={() => setShowImageOptionsModal(true)}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="Update photo"
            >
              <Ionicons name="camera" size={15} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          {/* User Name */}
          <View style={styles.userInfoSection}>
            <Text style={styles.userName} numberOfLines={1}>
              {user.name || 'Vasavi Varma'}
            </Text>

            {/* Status Pill (e.g. Available v) */}
            <TouchableOpacity
              style={styles.statusPillTouch}
              onPress={() => setShowStatusModal(true)}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Change Status"
            >
              <View style={styles.statusDot} />
              <Text style={styles.statusText}>{currentStatus}</Text>
              <Ionicons
                name="chevron-down"
                size={14}
                color={isDark ? '#E2E8F0' : '#0F172A'}
                style={styles.statusChevron}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* 2. Standalone Card: New Group */}
        <TouchableOpacity
          style={styles.newGroupCard}
          onPress={() => router.push('/(main)/groups/new' as any)}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="New Group"
        >
          <View style={styles.newGroupIconContainer}>
            <Ionicons name="people" size={22} color={iconColor} />
          </View>
          <View style={styles.newGroupContent}>
            <Text style={styles.newGroupTitle}>New Group</Text>
            <Text style={styles.newGroupSubtitle}>Create group with accepted contacts</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={chevronColor} />
        </TouchableOpacity>

        {/* 3. Unified Preferences Card (5 Rows) */}
        <View style={styles.card}>
          {/* Row 1: My QR Code */}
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
            <Ionicons name="chevron-forward" size={18} color={chevronColor} />
          </TouchableOpacity>

          {/* Row 2: Appearance */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={() => setShowThemeModal(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Appearance"
          >
            <View style={styles.menuIconContainer}>
              <Ionicons name="brush" size={20} color={iconColor} />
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

          {/* Row 3: Blocked Contacts */}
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
            <Ionicons name="chevron-forward" size={18} color={chevronColor} />
          </TouchableOpacity>

          {/* Row 4: Edit Name */}
          <TouchableOpacity
            style={styles.menuItem}
            onPress={handleOpenEditName}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Edit Name"
          >
            <View style={styles.menuIconContainer}>
              <Ionicons name="pencil" size={19} color={iconColor} />
            </View>
            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>Edit Name</Text>
              <Text style={styles.menuSubtitle}>
                {user.name || 'Vasavi Varma'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={chevronColor} />
          </TouchableOpacity>

          {/* Row 5: Settings */}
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
            <Ionicons name="chevron-forward" size={18} color={chevronColor} />
          </TouchableOpacity>
        </View>

        {/* 4. Standalone Card: Log Out */}
        <TouchableOpacity
          style={styles.logoutCard}
          onPress={handleLogout}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Log Out"
        >
          <View style={styles.logoutIconContainer}>
            <Ionicons name="exit-outline" size={22} color="#DC2626" />
          </View>
          <Text style={styles.logoutText}>Log Out</Text>
          <Ionicons name="chevron-forward" size={20} color="#DC2626" />
        </TouchableOpacity>

        {/* 5. Footer */}
        <View style={styles.footerContainer}>
          <Ionicons name="shield-checkmark-outline" size={15} color="#64748B" />
          <Text style={styles.footerText}>ChatApp v1.0.0 • Secure & Encrypted</Text>
        </View>
      </ScrollView>

      {/* Status Picker Modal */}
      <Modal
        visible={showStatusModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowStatusModal(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowStatusModal(false)}
        >
          <Pressable
            style={styles.modalContainer}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Status</Text>
              <Text style={styles.modalSubtitle}>
                Choose how your availability appears to contacts
              </Text>
            </View>

            <View style={styles.themeOptionList}>
              {STATUS_PRESETS.map((preset) => (
                <TouchableOpacity
                  key={preset.label}
                  style={[
                    styles.themeOption,
                    currentStatus === preset.label && styles.themeOptionSelected,
                  ]}
                  onPress={() => handleSelectStatus(preset.label)}
                  activeOpacity={0.7}
                >
                  <View
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                      backgroundColor: preset.color,
                      marginRight: 14,
                    }}
                  />
                  <Text style={styles.themeOptionLabel}>{preset.label}</Text>
                  {currentStatus === preset.label && (
                    <Ionicons
                      name="checkmark"
                      size={18}
                      color="#1D68FD"
                      style={{ marginLeft: 'auto' }}
                    />
                  )}
                </TouchableOpacity>
              ))}
            </View>

            <AppButton
              title="Close"
              variant="secondary"
              size="medium"
              onPress={() => setShowStatusModal(false)}
            />
          </Pressable>
        </Pressable>
      </Modal>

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
                  color={isInputFocused ? iconColor : (isDark ? '#64748B' : '#94A3B8')}
                />
                <TextInput
                  style={styles.editModalInput}
                  value={editName}
                  onChangeText={(text) => {
                    setEditName(text);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="Enter full name"
                  placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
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

      {/* Image Options Modal */}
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
              <Text style={styles.modalSubtitle}>Update your profile picture</Text>
            </View>

            <TouchableOpacity
              style={styles.photoOptionItem}
              onPress={handleTakePhoto}
              activeOpacity={0.7}
            >
              <Ionicons
                name="camera-outline"
                size={22}
                color={iconColor}
                style={styles.photoOptionIcon}
              />
              <Text style={styles.photoOptionText}>Take Photo</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.photoOptionItem}
              onPress={handlePickFromGallery}
              activeOpacity={0.7}
            >
              <Ionicons
                name="images-outline"
                size={22}
                color={iconColor}
                style={styles.photoOptionIcon}
              />
              <Text style={styles.photoOptionText}>Choose from Gallery</Text>
            </TouchableOpacity>

            {profileImageUri && (
              <TouchableOpacity
                style={styles.photoOptionItem}
                onPress={handleRemovePhoto}
                activeOpacity={0.7}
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
                  Remove Current Photo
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
                <ActivityIndicator size="small" color="#1D68FD" />
              </View>
            ) : blockedUsers.length === 0 ? (
              <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={36}
                  color={isDark ? '#64748B' : '#94A3B8'}
                  style={{ marginBottom: 8 }}
                />
                <Text
                  style={{
                    fontSize: 14,
                    color: isDark ? '#94A3B8' : '#64748B',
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
                      borderBottomColor: isDark ? '#1E2D4A' : '#F1F5F9',
                    }}
                  >
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text
                        style={{
                          fontSize: 15,
                          fontWeight: '700',
                          color: isDark ? '#F8FAFC' : '#0F172A',
                        }}
                      >
                        {bu.name || 'Unknown Contact'}
                      </Text>
                      <Text
                        style={{
                          fontSize: 12.5,
                          color: isDark ? '#94A3B8' : '#64748B',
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
                        backgroundColor: isDark ? '#1E293B' : '#EFF6FF',
                      }}
                      disabled={unblockingIds[bu.number]}
                    >
                      {unblockingIds[bu.number] ? (
                        <ActivityIndicator size="small" color="#1D68FD" />
                      ) : (
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: '700',
                            color: '#1D68FD',
                          }}
                        >
                          Unblock
                        </Text>
                      )}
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
    </View>
  );
};
