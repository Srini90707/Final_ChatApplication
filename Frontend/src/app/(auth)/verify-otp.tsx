import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { VerifyOtpScreen } from '@/screens';

export default function VerifyOtpRoute() {
  const params = useLocalSearchParams<{
    mode?: string;
    mobileNumber?: string;
    name?: string;
    cooldownSeconds?: string;
  }>();
  const cooldown = Number(params.cooldownSeconds);

  return (
    <VerifyOtpScreen
      mode={(params.mode as 'login' | 'register') || 'login'}
      mobileNumber={params.mobileNumber || ''}
      name={params.name || ''}
      cooldownSeconds={Number.isFinite(cooldown) && cooldown >= 0 ? cooldown : undefined}
    />
  );
}
