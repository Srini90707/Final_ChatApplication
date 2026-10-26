import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/theme';
import { qrApi } from '@/services/connection/qrApi';
import { Avatar, GradientButton, AppButton } from '@/components/common';
import { QrClaimResponseDto } from '@/types/connection';

export default function AddViaLinkRoute() {
  const { theme } = useTheme();
  const router = useRouter();
  const { t } = useLocalSearchParams<{ t: string }>();

  const [isLoading, setIsLoading] = useState(true);
  const [claimResult, setClaimResult] = useState<QrClaimResponseDto | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!t) {
      setErrorMsg('No invite token found in link.');
      setIsLoading(false);
      return;
    }

    const claim = async () => {
      try {
        setIsLoading(true);
        const res = await qrApi.claimToken(t);
        setClaimResult(res);
      } catch (err: any) {
        const message =
          err?.response?.data?.error || err?.message || 'Invalid or expired invite link.';
        setErrorMsg(message);
      } finally {
        setIsLoading(false);
      }
    };

    claim();
  }, [t]);

  const handleOpenChat = () => {
    if (!claimResult) return;
    router.replace({
      pathname: '/(main)/chat/[userId]' as any,
      params: { userId: claimResult.targetUserId },
    });
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={[styles.title, { color: theme.colors.text, marginTop: 16 }]}>
            Connecting...
          </Text>
        </View>
      ) : errorMsg ? (
        <View style={styles.center}>
          <View style={[styles.iconCircle, { backgroundColor: 'rgba(239, 68, 68, 0.1)' }]}>
            <Ionicons name="alert-circle-outline" size={48} color="#EF4444" />
          </View>
          <Text style={[styles.title, { color: theme.colors.text }]}>Unable to Connect</Text>
          <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>{errorMsg}</Text>
          <AppButton
            title="Go to Chats"
            onPress={() => router.replace('/(main)')}
            style={{ width: 200, marginTop: 24 }}
          />
        </View>
      ) : claimResult ? (
        <View style={styles.center}>
          <Avatar
            name={claimResult.targetUserName}
            imageUri={claimResult.targetProfileImage}
            size="xl"
          />
          <Text style={[styles.title, { color: theme.colors.text, marginTop: 16 }]}>
            {claimResult.targetUserName}
          </Text>
          <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
            {claimResult.message}
          </Text>

          <View style={{ width: 240, marginTop: 28, gap: 12 }}>
            {claimResult.status === 'CONNECTED' || claimResult.status === 'ALREADY_CONNECTED' ? (
              <GradientButton
                title="Start Chatting"
                onPress={handleOpenChat}
                icon="chatbubble-ellipses-outline"
              />
            ) : null}
            <AppButton
              title="Done"
              variant="outline"
              onPress={() => router.replace('/(main)')}
            />
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
});
