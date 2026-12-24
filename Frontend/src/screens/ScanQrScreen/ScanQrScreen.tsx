import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';

import { useTheme } from '@/theme';
import { AtmosphericBackground, Avatar, BottomSheet, GradientButton, AppButton } from '@/components/common';
import { qrApi } from '@/services/connection/qrApi';
import { QrClaimResponseDto } from '@/types/connection';
import { createStyles } from './ScanQrScreen.styles';

export const ScanQrScreen: React.FC = () => {
  const { theme } = useTheme();
  const styles = createStyles(theme);
  const router = useRouter();

  const [permission, requestPermission] = useCameraPermissions();
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [claimResult, setClaimResult] = useState<QrClaimResponseDto | null>(null);
  const [isSheetVisible, setIsSheetVisible] = useState(false);

  // Animated laser scan line
  const laserPosition = useSharedValue(0);

  useEffect(() => {
    laserPosition.value = withRepeat(
      withTiming(260, { duration: 1800, easing: Easing.linear }),
      -1,
      true
    );
  }, [laserPosition]);

  const animatedLaserStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: laserPosition.value }],
  }));

  const parseTokenFromScannedData = (data: string): string => {
    if (!data) return '';
    try {
      // Handles formats like: "chatapp://add?t=<token>" or "https://...?t=<token>"
      if (data.includes('?t=')) {
        const parts = data.split('?t=');
        if (parts.length > 1) {
          return parts[1].split('&')[0];
        }
      }
      if (data.includes('&t=')) {
        const parts = data.split('&t=');
        if (parts.length > 1) {
          return parts[1].split('&')[0];
        }
      }
    } catch {
      // Fallback to raw string
    }
    return data.trim();
  };

  const handleBarcodeScanned = async ({ data }: { data: string }) => {
    if (isProcessing || isSheetVisible) return;

    const token = parseTokenFromScannedData(data);
    if (!token) return;

    try {
      setIsProcessing(true);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      const response = await qrApi.claimToken(token);
      setClaimResult(response);
      setIsSheetVisible(true);
    } catch (error: any) {
      console.error('Failed to claim QR code:', error);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      const errorMessage =
        error?.response?.data?.error ||
        error?.message ||
        'This QR code is invalid, expired, or revoked.';
      Alert.alert('Unable to Connect', errorMessage, [
        {
          text: 'Scan Again',
          onPress: () => {
            setIsProcessing(false);
          },
        },
      ]);
    }
  };

  const handleCloseSheet = () => {
    setIsSheetVisible(false);
    setClaimResult(null);
    setIsProcessing(false);
  };

  const handleOpenChat = () => {
    if (!claimResult) return;
    handleCloseSheet();
    router.push({
      pathname: '/(main)/chat/[userId]' as any,
      params: { userId: claimResult.targetUserId },
    });
  };

  // Permission pending or denied
  if (!permission) {
    return (
      <View style={styles.permissionContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.permissionContainer}>
        <AtmosphericBackground />
        <View style={styles.permissionIconContainer}>
          <Ionicons name="camera-outline" size={44} color={theme.colors.primary} />
        </View>
        <Text style={styles.permissionTitle}>Camera Access Required</Text>
        <Text style={styles.permissionSubtitle}>
          ChatApp needs camera permission to scan your friend&apos;s QR code and instantly connect.
        </Text>
        <GradientButton
          title="Grant Camera Access"
          onPress={requestPermission}
          style={{ width: 240 }}
        />
        <TouchableOpacity
          style={{ marginTop: 20 }}
          onPress={() => router.back()}
          activeOpacity={0.7}
        >
          <Text style={{ color: theme.colors.textSecondary, fontSize: 14 }}>Not now</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.container}>
      <CameraView
        style={styles.camera}
        enableTorch={torchEnabled}
        barcodeScannerSettings={{
          barcodeTypes: ['qr'],
        }}
        onBarcodeScanned={isProcessing || isSheetVisible ? undefined : handleBarcodeScanned}
      />

      <SafeAreaView style={styles.overlay}>
        {/* Top Bar */}
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => router.back()}
            activeOpacity={0.7}
          >
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </TouchableOpacity>

          <Text style={styles.headerTitle}>Scan QR Code</Text>

          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => setTorchEnabled(prev => !prev)}
            activeOpacity={0.7}
          >
            <Ionicons
              name={torchEnabled ? 'flash' : 'flash-off'}
              size={22}
              color={torchEnabled ? '#FACC15' : '#FFFFFF'}
            />
          </TouchableOpacity>
        </View>

        {/* Viewfinder Target */}
        <View style={styles.viewfinderContainer}>
          <View style={styles.viewfinder}>
            {/* Corner indicators */}
            <View style={styles.cornerTL} />
            <View style={styles.cornerTR} />
            <View style={styles.cornerBL} />
            <View style={styles.cornerBR} />

            {/* Laser animation */}
            <Animated.View style={[styles.laser, animatedLaserStyle]} />
          </View>

          <View style={styles.hintContainer}>
            <Text style={styles.hintText}>
              Align the QR code within the frame to scan
            </Text>
          </View>
        </View>

        {/* Footer with My QR button */}
        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.myQrButton}
            onPress={() => router.push('/(main)/my-qr' as any)}
            activeOpacity={0.7}
          >
            <Ionicons name="qr-code-outline" size={20} color="#FFFFFF" />
            <Text style={styles.myQrText}>Show My QR Code</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* Result Bottom Sheet */}
      <BottomSheet
        visible={isSheetVisible}
        onClose={handleCloseSheet}
        title="Connection Result"
      >
        {claimResult && (
          <View style={styles.sheetContent}>
            <View style={styles.resultIconContainer}>
              <Avatar
                name={claimResult.targetUserName || 'User'}
                imageUri={claimResult.targetProfileImage}
                size="xl"
              />
            </View>

            <Text style={styles.resultTitle}>{claimResult.targetUserName}</Text>
            <Text style={styles.resultMessage}>{claimResult.message}</Text>

            <View style={styles.sheetActions}>
              {claimResult.status === 'CONNECTED' || claimResult.status === 'ALREADY_CONNECTED' ? (
                <>
                  <GradientButton
                    title={`Chat with ${claimResult.targetUserName.split(' ')[0]}`}
                    onPress={handleOpenChat}
                    icon="chatbubble-ellipses-outline"
                  />
                  <AppButton
                    title="Done"
                    variant="outline"
                    onPress={handleCloseSheet}
                  />
                </>
              ) : (
                <GradientButton
                  title="Done"
                  onPress={handleCloseSheet}
                />
              )}
            </View>
          </View>
        )}
      </BottomSheet>
    </View>
  );
};
