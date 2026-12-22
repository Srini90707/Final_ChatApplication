import { API_CONFIG } from '@/config/api';
import { ApiError } from '@/services/api/apiError';
import { notificationService } from '@/services/notification/notificationService';
import { storageService } from '@/services/storage/storageService';
import { websocketService } from '@/services/websocket/websocketService';
import { AuthResponse, SendOtpResponse } from '@/types/auth';
import { validateName, validateOtp, validatePhone } from '@/utils/validation';
import { authApi } from './authApi';

/** Longest wait for a push token before signing in without one (it is synced later anyway). */
const PUSH_TOKEN_WAIT_MS = 2500;

/**
 * Proof that a number passed SMS verification, kept only in memory between the code step and the
 * name step of a new account. Single use on the server, and short-lived.
 */
interface PendingVerification {
  mobileNumber: string;
  token: string;
  expiresAt: number;
}

function verificationRequired(): ApiError {
  return new ApiError(
    'Your verification has expired. Please request a new code.',
    401,
    'VERIFICATION_REQUIRED'
  );
}

class AuthService {
  private pending: PendingVerification | null = null;

  /**
   * Asks the server to text a verification code (sent by 2Factor). Nothing about the code comes
   * back: the user types it from the SMS, or Android/iOS fill it in from the SMS.
   */
  async sendOtp(rawMobile: string): Promise<SendOtpResponse> {
    const phoneCheck = validatePhone(rawMobile);
    if (!phoneCheck.isValid) {
      throw new ApiError(phoneCheck.error || 'Please enter a valid mobile number.', 400, 'INVALID_PHONE');
    }
    const mobileNumber = phoneCheck.value;

    // Warm up the push token while the SMS travels, so sign-in can attach it without waiting.
    notificationService.registerForPushNotificationsAsync(mobileNumber).catch(() => undefined);

    this.pending = null;
    const res = await authApi.sendOtp(mobileNumber);
    return {
      success: res.success,
      message: res.message,
      mobileNumber: res.number || mobileNumber,
      cooldownSeconds: res.cooldownSeconds ?? API_CONFIG.OTP_RESEND_COOLDOWN_SECONDS,
      expiresInSeconds: res.expiresInSeconds,
    };
  }

  resendOtp(rawMobile: string): Promise<SendOtpResponse> {
    return this.sendOtp(rawMobile);
  }

  /**
   * Checks the code. An existing account is signed in straight away; a new number returns
   * isNewUser and keeps the verification for {@link completeRegistration}.
   */
  async verifyOtp(
    rawMobile: string,
    rawOtp: string
  ): Promise<{ isNewUser: boolean; authResponse?: AuthResponse }> {
    const mobileNumber = validatePhone(rawMobile).value;
    const otpCheck = validateOtp(rawOtp);
    if (!otpCheck.isValid) {
      throw new ApiError(otpCheck.error || 'Please enter the 6-digit code.', 400, 'INVALID_OTP');
    }

    const verified = await authApi.verifyOtp(mobileNumber, otpCheck.value);
    if (!verified?.verified || !verified.verificationToken) {
      throw new ApiError('Incorrect code. Please check and try again.', 400, 'INVALID_OTP');
    }

    if (!verified.userExists) {
      this.pending = {
        mobileNumber,
        token: verified.verificationToken,
        // A little under the server's lifetime, so the app never sends a token the server just dropped.
        expiresAt: Date.now() + Math.max(0, verified.expiresInSeconds - 15) * 1000,
      };
      return { isNewUser: true };
    }

    const pushToken = await this.pushTokenFor(mobileNumber);
    const response = await authApi.loginUser(mobileNumber, verified.verificationToken, pushToken);
    await storageService.saveAuthSession(response.accessToken, response.user, response.refreshToken);
    return { isNewUser: false, authResponse: response };
  }

  /** Creates the account for the number verified by {@link verifyOtp}. */
  async completeRegistration(name: string, rawMobile: string): Promise<AuthResponse> {
    const nameCheck = validateName(name);
    if (!nameCheck.isValid) {
      throw new ApiError(nameCheck.error || 'Please enter your full name.', 400, 'VALIDATION_ERROR');
    }
    const mobileNumber = validatePhone(rawMobile).value;

    const pending = this.pending;
    if (!pending || pending.mobileNumber !== mobileNumber || Date.now() >= pending.expiresAt) {
      this.pending = null;
      throw verificationRequired();
    }

    try {
      const pushToken = await this.pushTokenFor(mobileNumber);
      const response = await authApi.registerUser(mobileNumber, nameCheck.value, pending.token, pushToken);
      this.pending = null;
      await storageService.saveAuthSession(response.accessToken, response.user, response.refreshToken);
      return response;
    } catch (err: unknown) {
      if (ApiError.isApiError(err) && err.code === 'VERIFICATION_REQUIRED') {
        this.pending = null;
        throw verificationRequired();
      }
      throw err;
    }
  }

  /** Terminates the session locally and on the server, and disconnects real-time services. */
  async logout(): Promise<void> {
    this.pending = null;
    try {
      websocketService.disconnect();
      const session = await storageService.getAuthSession();
      await storageService.clearAuthSession();
      if (session?.refreshToken) {
        // Revoke on the server too, so a copy of the refresh token can no longer be used.
        await authApi.logout(session.refreshToken);
      }
    } catch {
      // Ensure local state clears regardless of API failure
    }
  }

  private async pushTokenFor(mobileNumber: string): Promise<string | null> {
    try {
      return await Promise.race([
        notificationService.getOrFetchToken(mobileNumber),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), PUSH_TOKEN_WAIT_MS)),
      ]);
    } catch {
      return null;
    }
  }
}

export const authService = new AuthService();
