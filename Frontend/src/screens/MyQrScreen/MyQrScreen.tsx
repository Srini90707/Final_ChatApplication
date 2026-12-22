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
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import QRCode from 'react-native-qrcode-svg';

import { useTheme } from '@/theme';
import { useAuth } from '@/hooks/useAuth';
import { AtmosphericBackground, Avatar, Loading } from '@/components/common';
import { qrApi } from '@/services/connection/qrApi';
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

  const handleRegenerate = () => {
    Alert.alert(
      'Regenerate QR Code?',
      'Your previous QR code will immediately stop working. Anyone with the old code will no longer be able to connect with you.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Regenerate',
          style: 'destructive',
          onPress: async () => {
            try {
              setIsRegenerating(true);
              const refreshed = await qrApi.regenerateToken();
              setQrData(refreshed);
              Alert.alert('Success', 'New QR code created! Old codes have been revoked.');
            } catch (error) {
              console.error('Failed to regenerate QR code:', error);
              Alert.alert('Error', 'Failed to regenerate QR code.');
            } finally {
              setIsRegenerating(false);
            }
          },
        },
      ]
    );
  };

  const handleShare = async () => {
    if (!qrData?.qrLink) return;
    try {
      await Share.share({
        message: `Connect with me on ChatApp! Add me directly using this link:\n${qrData.qrLink}`,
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

          <Text style={styles.qrHint}>
            Scan with ChatApp to connect with me
          </Text>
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
              trackColor={{ false: theme.isDark ? '#2D3E5E' : '#E3E6F2', true: '#5465F0' }}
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
            onPress={handleRegenerate}
            disabled={isRegenerating}
            activeOpacity={0.7}
          >
            {isRegenerating ? (
              <ActivityIndicator size="small" color={theme.colors.textSecondary} style={styles.regeneratingIndicator} />
            ) : (
              <Ionicons name="refresh-outline" size={16} color={theme.colors.textSecondary} />
            )}
            <Text style={styles.regenerateText}>
              {isRegenerating ? 'Regenerating...' : 'Regenerate QR Code'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};
