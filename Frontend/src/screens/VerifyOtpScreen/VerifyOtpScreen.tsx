import React, { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AuthButton,
  AuthError,
  AuthHeader,
  OTPInput,
} from '@/components/auth';
import { AtmosphericBackground, Avatar } from '@/components/common';
import { API_CONFIG } from '@/config/api';
import { useAuth } from '@/hooks/useAuth';
import { ApiError } from '@/services/api/apiError';
import { getErrorMessage } from '@/services/api/errorHandler';
import { authService } from '@/services/auth/authService';
import { useTheme, useThemedStyles } from '@/theme';
import { maskPhoneNumber } from '@/utils/phoneUtils';
import { validateName, validateOtp } from '@/utils/validation';
import { createStyles } from './VerifyOtpScreen.styles';

interface VerifyOtpScreenProps {
  mobileNumber: string;
  name?: string;
  mode?: 'login' | 'register';
  /** Seconds until a new code may be requested, as the server said when sending. */
  cooldownSeconds?: number;
}

/** The server's wait time on a rate-limit error, if it sent one. */
function retryAfter(err: unknown): number | undefined {
  return ApiError.isApiError(err) ? err.numberDetail('retryAfterSeconds') : undefined;
}

export const VerifyOtpScreen: React.FC<VerifyOtpScreenProps> = ({
  mobileNumber,
  name: initialName = '',
  cooldownSeconds,
}) => {
  const router = useRouter();
  const { login, register } = useAuth();
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [step, setStep] = useState<'otp' | 'name'>('otp');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState(initialName);
  const [nameFocused, setNameFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number>(
    cooldownSeconds ?? API_CONFIG.OTP_RESEND_COOLDOWN_SECONDS
  );
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (countdown <= 0) return;

    const interval = setInterval(() => {
      setCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(interval);
  }, [countdown]);

  const handleVerifyOtp = useCallback(
    async (codeToVerify?: string) => {
      if (loading) return;
      const code = codeToVerify || otp;
      const otpValidation = validateOtp(code);
      if (!otpValidation.isValid) {
        setError(otpValidation.error || 'Please enter the 6-digit OTP.');
        return;
      }

      setError(null);
      setLoading(true);

      try {
        const result = await authService.verifyOtp(mobileNumber, otpValidation.value);

        if (!result.isNewUser && result.authResponse) {
          await login(result.authResponse.accessToken, result.authResponse.user);
          router.replace('/(main)');
        } else {
          setStep('name');
        }
      } catch (err: unknown) {
        setError(getErrorMessage(err, 'Incorrect code. Please check and try again.'));
        setOtp('');
        const wait = retryAfter(err);
        if (wait !== undefined) setCountdown(wait);
      } finally {
        setLoading(false);
      }
    },
    [otp, mobileNumber, login, router, loading]
  );

  const handleCompleteRegistration = async () => {
    if (loading) return;
    setError(null);

    const nameValidation = validateName(name);
    if (!nameValidation.isValid) {
      setError(nameValidation.error || 'Please enter your full name.');
      return;
    }

    setLoading(true);
    try {
      const result = await authService.completeRegistration(
        nameValidation.value,
        mobileNumber
      );
      await register(result.accessToken, result.user);
      router.replace('/(main)');
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Unable to complete registration. Please try again.'));
      if (ApiError.isApiError(err) && err.code === 'VERIFICATION_REQUIRED') {
        // The verification lapsed: back to the code step to request a fresh code.
        setOtp('');
        setCountdown(0);
        setStep('otp');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (countdown > 0 || resending) return;

    setError(null);
    setResending(true);
    try {
      const res = await authService.resendOtp(mobileNumber);
      setCountdown(res.cooldownSeconds);
      setOtp('');
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Unable to resend the code. Try again.'));
      const wait = retryAfter(err);
      if (wait !== undefined) setCountdown(wait);
    } finally {
      setResending(false);
    }
  };

  const minutes = Math.floor(countdown / 60);
  const seconds = countdown % 60;
  const formattedCountdown = `${minutes < 10 ? `0${minutes}` : minutes}:${seconds < 10 ? `0${seconds}` : seconds}`;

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
          {step === 'otp' ? (
            <>
              <AuthHeader
                title="Verify your number"
                subtitle="Enter the 6-digit code we sent by SMS to"
                iconName="chatbubble-ellipses"
                onBack={() => router.back()}
              />

              {/* Number the code was sent to, with a quick way to fix a typo */}
              <TouchableOpacity
                style={styles.phoneChip}
                onPress={() => router.back()}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel="Change phone number"
              >
                <Text style={styles.phoneChipNumber}>{maskPhoneNumber(mobileNumber)}</Text>
                <View style={styles.phoneChipDivider} />
                <Ionicons name="create-outline" size={14} color={theme.colors.primary} />
                <Text style={styles.phoneChipEdit}>Change</Text>
              </TouchableOpacity>

              <AuthError message={error} />

              <OTPInput
                value={otp}
                onChange={(val) => {
                  setOtp(val);
                  if (error) setError(null);
                }}
                onComplete={(fullCode) => handleVerifyOtp(fullCode)}
                error={Boolean(error)}
                disabled={loading}
              />

              <AuthButton
                title="Verify"
                onPress={() => handleVerifyOtp()}
                loading={loading}
                disabled={otp.length !== 6}
              />

              <View style={styles.resendContainer}>
                <Text style={styles.resendPrompt}>{"Didn't receive the code?"}</Text>

                {countdown > 0 ? (
                  <View style={styles.timerBlock}>
                    <Ionicons name="time-outline" size={15} color={theme.colors.textMuted} />
                    <Text style={styles.resendDisabledText}>Resend in</Text>
                    <Text style={styles.countdownTimer}>{formattedCountdown}</Text>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.resendButton}
                    onPress={handleResend}
                    disabled={resending}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={styles.resendText}>
                      {resending ? 'Sending...' : 'Resend code'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Fills the rest of the screen and anchors a reassurance note at the bottom */}
              <View style={styles.bottomSpacer} />
              <View style={styles.secureNote}>
                <Ionicons name="lock-closed" size={13} color={theme.colors.textMuted} />
                <Text style={styles.secureNoteText}>
                  Your number is only used to sign you in securely
                </Text>
              </View>
            </>
          ) : (
            <>
              <AuthHeader
                title="What's your name?"
                subtitle="Please enter your name to complete your registration"
                onBack={() => setStep('otp')}
              />

              <AuthError message={error} />

              <View style={styles.nameAvatarWrapper}>
                <Avatar
                  name={name.trim() || 'New User'}
                  size="xlarge"
                />
              </View>

              <View style={styles.nameInputContainer}>
                <Text style={styles.label}>Full Name</Text>
                <TextInput
                  style={[
                    styles.textInput,
                    nameFocused && styles.textInputFocused,
                    Boolean(error && name.trim().length < 2) && styles.textInputError,
                  ]}
                  value={name}
                  onChangeText={(val) => {
                    setName(val);
                    if (error) setError(null);
                  }}
                  placeholder="e.g. John Doe"
                  placeholderTextColor={theme.colors.placeholder}
                  autoCapitalize="words"
                  autoFocus
                  editable={!loading}
                  onFocus={() => setNameFocused(true)}
                  onBlur={() => setNameFocused(false)}
                  accessibilityLabel="Full name input"
                />
              </View>

              <AuthButton
                title="Get Started"
                onPress={handleCompleteRegistration}
                loading={loading}
                disabled={name.trim().length < 2}
              />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};
