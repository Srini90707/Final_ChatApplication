import React, { useCallback } from 'react';
import { useRouter } from 'expo-router';
import { SplashScreen } from '@/components/common';
import { useAuth } from '@/hooks/useAuth';
import { storageService } from '@/services/storage/storageService';

export default function IndexRoute() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();

  const handleFinish = useCallback(() => {
    if (isAuthenticated) {
      router.replace('/(main)');
    } else {
      storageService
        .isOnboardingCompleted()
        .then((completed) => {
          if (completed) {
            router.replace('/(auth)/register');
          } else {
            router.replace('/(auth)/onboarding');
          }
        })
        .catch(() => {
          router.replace('/(auth)/onboarding');
        });
    }
  }, [isAuthenticated, router]);

  return (
    <SplashScreen
      isReady={!isLoading}
      onFinish={handleFinish}
    />
  );
}
