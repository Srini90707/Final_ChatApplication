import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Switch,
  Share,
  Alert,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import QRCode from 'react-native-qrcode-svg';

import { useTheme } from '@/theme';
import { useAuth } from '@/hooks/useAuth';
import { AtmosphericBackground, Avatar, ConfirmDialog, Loading } from '@/components/common';
import { qrApi } from '@/services/connection/qrApi';
import { API_BASE } from '@/config/api';
import { QrTokenDto } from '@/types/connection';
import { createStyles } from './MyQrScreen.styles';

export const MyQrScreen: React.FC = () => {
  const { theme } = useTheme();
  const styles = createStyles(theme);
  // QR grows with the screen: as wide as the card allows, but capped by screen height so the
  // Instant Connect row and the buttons still fit below it.
  const { width: screenW, height: screenH } = useWindowDimensions();
  const cardInnerWidth = Math.min(screenW - 32, 420) - 36 - 26;
  const qrSize = Math.round(Math.max(180, Math.min(cardInnerWidth, screenH * 0.34, 300)));
  const router = useRouter();
  const { user } = useAuth();

  const [qrData, setQrData] = useState<QrTokenDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdatingSettings, setIsUpdatingSettings] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [showRegenerateDialog, setShowRegenerateDialog] = useState(false);
  const [justRegenerated, setJustRegenerated] = useState(false);

  const fetchQrToken = useCallback(async () => {
    try {
      setIsLoading(true);
      const data = await qrApi.getMyQrToken();
      setQrData(data);
    } catch (error) {
      console.error('Failed to load QR token:', error);
      Alert.alert('Error', 'Unable to generate QR code. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchQrToken();
  }, [fetchQrToken]);

  const handleToggleInstantConnect = async (value: boolean) => {
    if (!qrData || isUpdatingSettings) return;
    try {
      setIsUpdatingSettings(true);
      // Optimistic update
      setQrData(prev => (prev ? { ...prev, instantConnect: value } : null));
      const updated = await qrApi.updateSettings(value);
      setQrData(updated);
    } catch (error) {
      console.error('Failed to update QR settings:', error);
      // Rollback
      setQrData(prev => (prev ? { ...prev, instantConnect: !value } : null));
      Alert.alert('Error', 'Failed to update instant connect setting.');
    } finally {
      setIsUpdatingSettings(false);
    }
  };

  const handleConfirmRegenerate = async () => {
    try {
      setIsRegenerating(true);
      const refreshed = await qrApi.regenerateToken();
      setQrData(refreshed);
      setShowRegenerateDialog(false);
      setJustRegenerated(true);
    } catch (error) {
      console.error('Failed to regenerate QR code:', error);
      setShowRegenerateDialog(false);
      Alert.alert('Error', 'Failed to regenerate QR code.');
    } finally {
      setIsRegenerating(false);
    }
  };

  // The "new code ready" note under the QR fades back to the normal hint after a few seconds.
  useEffect(() => {
    if (!justRegenerated) return;
    const t = setTimeout(() => setJustRegenerated(false), 3500);
    return () => clearTimeout(t);
  }, [justRegenerated]);

  const handleShare = async () => {
    if (!qrData?.token) return;
    // Messaging apps only make http(s) links tappable, never chatapp://. The server's /invite
    // page opens the app on the add-contact screen.
    const inviteUrl = `${API_BASE.replace(/\/+$/, '')}/invite?t=${encodeURIComponent(qrData.token)}`;
    try {
      await Share.share({
        message: `Connect with me on ChatApp! Tap to add me:\n${inviteUrl}`,
        title: 'Add me on ChatApp',
      });
    } catch (error) {
      console.error('Error sharing link:', error);
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <AtmosphericBackground />
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.headerButton}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={20} color={theme.colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>My QR Code</Text>
          <View style={{ width: 38 }} />
        </View>
        <Loading message="Generating your secure QR code..." />
      </SafeAreaView>
    );
  }

  const qrValue = qrData?.qrLink || `chatapp://add?t=${qrData?.token || ''}`;

  return (
    <SafeAreaView style={styles.container}>
      {/* Diffuse Watercolor Ambient Background */}
      <AtmosphericBackground />

      {/* Top Navigation */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerButton}
          onPress={() => router.back()}
          activeOpacity={0.7}
        >
          <Ionicons name="arrow-back" size={20} color={theme.colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My QR Code</Text>
        <TouchableOpacity
          style={styles.headerButton}
          onPress={() => router.push('/(main)/scan-qr' as any)}
          activeOpacity={0.7}
        >
          <Ionicons name="scan-outline" size={20} color="#5465F0" />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
      >
        <View style={styles.topSection}>
        {/* Main QR Card */}
        <View style={styles.card}>
          {/* Compact identity row: avatar + name side by side */}
          <View style={styles.identityRow}>
            <Avatar
              name={user?.name || 'User'}
              imageUri={user?.profileImage}
              size={52}
            />
            <View style={styles.identityText}>
              <Text style={styles.userName} numberOfLines={1}>
                {user?.name || 'My Profile'}
              </Text>
              <Text style={styles.userCaption}>ChatApp contact</Text>
            </View>
          </View>

          <View style={styles.qrContainer}>
            {qrValue ? (
              <QRCode
                value={qrValue}
                size={qrSize}
                color="#1F2440"
                backgroundColor="#FFFFFF"
                logoMargin={2}
                logoSize={36}
                logoBorderRadius={18}
              />
            ) : (
              <ActivityIndicator size="large" color="#5465F0" />
            )}
          </View>

          {justRegenerated ? (
            <View style={styles.successHint}>
              <Ionicons name="checkmark-circle" size={15} color="#22C55E" />
              <Text style={styles.successHintText}>New code ready · old codes revoked</Text>
            </View>
          ) : (
            <Text style={styles.qrHint}>Scan with ChatApp to connect with me</Text>
          )}
        </View>

        {/* Instant Connect Settings Card */}
        <View style={styles.settingsCard}>
          <View style={styles.settingsRow}>
            <View style={styles.settingsTextContainer}>
              <Text style={styles.settingsTitle}>Instant Connect</Text>
              <Text style={styles.settingsSubtitle}>
                {qrData?.instantConnect
                  ? 'People who scan connect right away'
                  : 'Scans send a request for your approval'}
              </Text>
            </View>
            <Switch
              value={qrData?.instantConnect ?? true}
              onValueChange={handleToggleInstantConnect}
              disabled={isUpdatingSettings}
              trackColor={{ false: theme.isDark ? '#2E3552' : '#E3E6F2', true: '#5465F0' }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        </View>

        {/* Action Buttons (pinned to the bottom of the screen) */}
        <View style={styles.actionsContainer}>
          <TouchableOpacity
            style={styles.shareButtonContainer}
            onPress={handleShare}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={['#5465F0', '#8B6CF0']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.shareButtonGradient}
            >
              <Ionicons name="share-social-outline" size={18} color="#FFFFFF" />
              <Text style={styles.shareButtonText}>Share Invite Link</Text>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.regenerateButton}
            onPress={() => setShowRegenerateDialog(true)}
            disabled={isRegenerating}
            activeOpacity={0.7}
          >
            <Ionicons name="refresh-outline" size={16} color={theme.colors.textSecondary} />
            <Text style={styles.regenerateText}>Regenerate QR Code</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={showRegenerateDialog}
        icon="refresh"
        destructive
        title="Regenerate QR code?"
        message="Your current QR code and invite link will stop working right away. Anyone with the old code won't be able to connect with you."
        confirmText="Regenerate"
        loading={isRegenerating}
        onConfirm={handleConfirmRegenerate}
        onCancel={() => setShowRegenerateDialog(false)}
      />
    </SafeAreaView>
  );
};
