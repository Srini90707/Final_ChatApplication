import React, { useEffect } from 'react';
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as NavigationThemeProvider,
  Stack,
} from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '@/context/AuthContext';
import { CallProvider } from '@/context/CallContext';
import { notificationService } from '@/services/notification/notificationService';
import { AppThemeProvider, useTheme } from '@/theme';
import { requestCallPermissions } from '@/utils/callPermissions';

function AppNavigation() {
  const { isDark } = useTheme();

  useEffect(() => {
    // Pre-initialize push notifications so device token is ready before auth
    notificationService.registerForPushNotificationsAsync();

    // Sequence microphone permission request cleanly after initial screen render
    const timer = setTimeout(() => {
      requestCallPermissions(false);
    }, 1000);

    return () => clearTimeout(timer);
  }, []);

  return (
    <NavigationThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(main)" />
      </Stack>
    </NavigationThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <AuthProvider>
        <CallProvider>
          <AppNavigation />
        </CallProvider>
      </AuthProvider>
    </AppThemeProvider>
  );
}
