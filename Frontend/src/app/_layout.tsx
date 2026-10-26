import React, { useEffect } from 'react';
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as NavigationThemeProvider,
  Stack,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  CheckinPromptModal,
  MeetSafeLiveModal,
  StartMeetSafeModal,
} from '@/components/meetsafe';
import { AuthProvider } from '@/context/AuthContext';
import { CallProvider } from '@/context/CallContext';
import { MeetSafeProvider } from '@/context/MeetSafeContext';
import { notificationService } from '@/services/notification/notificationService';
import { AppThemeProvider, useTheme } from '@/theme';
import { requestCallPermissions } from '@/utils/callPermissions';

import { requireOptionalNativeModule } from 'expo';

import { useRouter } from 'expo-router';
import { checkInitialNotification, setupNotifeeForeground } from '@/services/notification/notifeeService';

function AppNavigation() {
  const { isDark } = useTheme();
  const router = useRouter();

  useEffect(() => {
    // Disable Expo Dev Client floating gear action button
    try {
      const DevMenu =
        requireOptionalNativeModule('DevMenuPreferences') ||
        requireOptionalNativeModule('ExpoDevMenu') ||
        requireOptionalNativeModule('ExpoDevMenuInternal');
      DevMenu?.setPreferencesAsync?.({ showFloatingActionButton: false });
      DevMenu?.setShowFloatingActionButton?.(false);
    } catch {}

    // Pre-initialize push notifications so device token is ready before auth
    notificationService.registerForPushNotificationsAsync();

    const navigateToChat = (chatId: string) => {
      if (!chatId) return;
      if (chatId.includes('-') && !chatId.startsWith('+')) {
        router.push(`/(main)/groups/${encodeURIComponent(chatId)}`);
      } else {
        router.push(`/(main)/chat/${encodeURIComponent(chatId)}`);
      }
    };

    const navigateToCall = (callData: any) => {
      if (!callData?.callId) return;
      router.push({
        pathname: '/(main)/incoming-call',
        params: {
          callId: callData.callId,
          callerId: callData.callerId,
          callerName: callData.callerName,
          receiverId: callData.receiverId,
          callType: callData.callType,
          channelName: callData.channelName,
          agoraAppId: callData.agoraAppId,
          agoraToken: callData.agoraToken,
          startedAt: callData.startedAt,
        },
      });
    };

    const cleanupNotifee = setupNotifeeForeground(navigateToChat, navigateToCall);
    checkInitialNotification(navigateToChat, navigateToCall);

    // Sequence microphone permission request cleanly after initial screen render
    const timer = setTimeout(() => {
      requestCallPermissions(false);
    }, 1000);

    return () => {
      clearTimeout(timer);
      cleanupNotifee();
    };
  }, []);

  return (
    <NavigationThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(main)" />
      </Stack>
      {/* Global Safety Modals */}
      <StartMeetSafeModal />
      <CheckinPromptModal />
      <MeetSafeLiveModal />
    </NavigationThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <AuthProvider>
        <CallProvider>
          <MeetSafeProvider>
            <AppNavigation />
          </MeetSafeProvider>
        </CallProvider>
      </AuthProvider>
    </AppThemeProvider>
  );
}
