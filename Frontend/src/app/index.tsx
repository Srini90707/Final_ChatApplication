import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Loading } from '@/components/common';
import { useAuth } from '@/hooks/useAuth';
import { storageService } from '@/services/storage/storageService';
import { Theme, useThemedStyles } from '@/theme';

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });

export default function IndexRoute() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const styles = useThemedStyles(createStyles);

  useEffect(() => {
    if (!isLoading) {
      if (isAuthenticated) {
        router.replace('/(main)');
      } else {
        storageService.isOnboardingCompleted().then((completed) => {
          if (completed) {
            router.replace('/(auth)/register');
          } else {
            router.replace('/(auth)/onboarding');
          }
        }).catch(() => {
          router.replace('/(auth)/onboarding');
        });
      }
    }
  }, [isAuthenticated, isLoading, router]);

  return (
    <View style={styles.container}>
      <Loading message="Restoring session..." />
    </View>
  );
}
