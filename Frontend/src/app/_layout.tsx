import React, { useEffect } from 'react';
import { AppState } from 'react-native';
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
import {
  type CallLaunchData,
  checkInitialNotification,
  setupNotifeeForeground,
} from '@/services/notification/notifeeService';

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

    const navigateToCall = (callData: CallLaunchData) => {
      const param = (key: string) => (callData[key] == null ? '' : String(callData[key]));
      if (!param('callId')) return;
      router.push({
        pathname: '/(main)/incoming-call',
        params: {
          callId: param('callId'),
          callerId: param('callerId'),
          callerName: param('callerName'),
          receiverId: param('receiverId'),
          callType: param('callType'),
          channelName: param('channelName'),
          agoraAppId: param('agoraAppId'),
          agoraToken: param('agoraToken'),
          startedAt: param('startedAt'),
          // "Accept" pressed on the notification: answer straight away, like a phone call.
          autoAnswer: callData.autoAnswer ? '1' : '',
        },
      });
    };

    const cleanupNotifee = setupNotifeeForeground(navigateToChat, navigateToCall);
    checkInitialNotification(navigateToChat, navigateToCall);

    // A notification that brings the app back from the background (e.g. "Accept" on an incoming
    // call) is reported as the initial notification of that resume; handled calls are de-duplicated.
    const appStateSub = AppState.addEventListener('change', (next) => {
      if (next === 'active') checkInitialNotification(navigateToChat, navigateToCall);
    });

    // Sequence microphone permission request cleanly after initial screen render
    const timer = setTimeout(() => {
      requestCallPermissions(false);
    }, 1000);

    return () => {
      clearTimeout(timer);
      appStateSub.remove();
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
