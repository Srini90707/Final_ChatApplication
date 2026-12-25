import React, { useEffect, useMemo } from 'react';
import { AppState, Appearance } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as NavigationThemeProvider,
  Stack,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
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
import { askOnce } from '@/utils/askOnce';

import { requireOptionalNativeModule } from 'expo';

import { useRouter } from 'expo-router';
import {
  type CallLaunchData,
  checkInitialNotification,
  setupNotifeeForeground,
} from '@/services/notification/notifeeService';

function AppNavigation() {
  const { isDark, theme } = useTheme();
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

    // Microphone up front (so an incoming call can be answered at once), but only on the first
    // launch: after that it is asked when placing or answering a call, not at every app start.
    const timer = setTimeout(() => {
      askOnce('startup_microphone', () => requestCallPermissions(false));
    }, 1000);

    return () => {
      clearTimeout(timer);
      appStateSub.remove();
      cleanupNotifee();
    };
  }, []);

  // Navigation colours follow the app palette, so screen transitions and
  // the area behind screens never flash pure white/black.
  const navTheme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.colors.primary,
        background: theme.colors.background,
        card: theme.colors.surface,
        text: theme.colors.textPrimary,
        border: theme.colors.border,
      },
    };
  }, [isDark, theme]);

  // Native UI (alerts, keyboard, root window) follows the in-app theme
  // instead of the phone's system setting.
  // Only when it actually differs: on Android each call switches the app's night mode, a
  // configuration change that redraws every window (a whole-app blink).
  useEffect(() => {
    const scheme = isDark ? 'dark' : 'light';
    if (Appearance.getColorScheme() !== scheme) {
      Appearance.setColorScheme?.(scheme);
    }
    SystemUI.setBackgroundColorAsync(theme.colors.background).catch(() => {});
  }, [isDark, theme]);

  return (
    <NavigationThemeProvider value={navTheme}>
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
    // Gesture Handler gestures (swipe a message to reply, photo zoom) only work inside this root.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppThemeProvider>
        <AuthProvider>
          <CallProvider>
            <MeetSafeProvider>
              <AppNavigation />
            </MeetSafeProvider>
          </CallProvider>
        </AuthProvider>
      </AppThemeProvider>
    </GestureHandlerRootView>
  );
}
