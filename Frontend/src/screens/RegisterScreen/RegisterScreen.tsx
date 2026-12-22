import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AuthButton,
  AuthError,
  AuthHeader,
  PhoneInput,
} from '@/components/auth';
import { AtmosphericBackground, ServerConfigModal } from '@/components/common';
import {
  getErrorMessage,
  isNetworkOrServerConnectivityError,
} from '@/services/api/errorHandler';
import { ApiError } from '@/services/api/apiError';
import { authService } from '@/services/auth/authService';
import { useThemedStyles } from '@/theme';
import { validatePhone } from '@/utils/validation';
import { createStyles } from './RegisterScreen.styles';

export const RegisterScreen: React.FC = () => {
  const router = useRouter();
  const styles = useThemedStyles(createStyles);
  const [mobileNumber, setMobileNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isConnectivityError, setIsConnectivityError] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);

  const handleContinue = async () => {
    if (loading) return;
    setError(null);
    setIsConnectivityError(false);

    const validation = validatePhone(mobileNumber);
    if (!validation.isValid) {
      setError(validation.error || 'Please enter a valid mobile number.');
      return;
    }

    const goToVerify = (cooldownSeconds: number) =>
      router.push({
        pathname: '/(auth)/verify-otp',
        params: {
          mobileNumber: validation.value,
          cooldownSeconds: String(cooldownSeconds),
        },
      });

    setLoading(true);
    try {
      const res = await authService.sendOtp(validation.value);
      goToVerify(res.cooldownSeconds);
    } catch (err: unknown) {
      if (ApiError.isApiError(err) && err.code === 'RESEND_COOLDOWN') {
        // A code was sent moments ago (e.g. the user came back from the code screen): it is still
        // valid, so go and enter it instead of blocking on the cooldown.
        goToVerify(err.numberDetail('retryAfterSeconds') ?? 0);
        return;
      }
      const isConn = isNetworkOrServerConnectivityError(err);
      setIsConnectivityError(isConn);
      setError(getErrorMessage(err, 'Unable to send OTP. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const isFormValid = mobileNumber.length === 10;

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Diffuse Watercolor Ambient Background */}
      <AtmosphericBackground />

      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.contentContainer}>
            <AuthHeader
              showLogo
              title="Welcome to Chat"
              subtitle="Enter your mobile number to get started"
              // Pointing the app at another server is a development tool only.
              onLogoLongPress={__DEV__ ? () => setShowServerConfig(true) : undefined}
            />

            <AuthError
              message={error}
              actionLabel={__DEV__ && isConnectivityError ? 'Tap to change Server IP / URL' : undefined}
              onAction={__DEV__ && isConnectivityError ? () => setShowServerConfig(true) : undefined}
            />

            <View style={styles.inputWrapper}>
              <PhoneInput
                value={mobileNumber}
                onChangeText={(val) => {
                  setMobileNumber(val);
                  if (error) setError(null);
                }}
                label="Mobile Number"
                placeholder="Enter mobile number"
                disabled={loading}
              />
            </View>

            <View style={styles.buttonWrapper}>
              <AuthButton
                title="Continue"
                onPress={handleContinue}
                loading={loading}
                disabled={!isFormValid}
              />
            </View>

            <Text style={styles.securityNote}>
              We will send you a 6-digit verification code to confirm your phone number.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <ServerConfigModal
        visible={showServerConfig}
        onClose={() => setShowServerConfig(false)}
      />
    </SafeAreaView>
  );
};
