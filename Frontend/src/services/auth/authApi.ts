import { AUTH_ENDPOINTS } from '@/config/api';
import { apiClient } from '@/services/api/apiClient';
import { ApiError } from '@/services/api/apiError';
import { notificationService } from '@/services/notification/notificationService';
import {
  AuthResponse,
  BackendAuthResponseDto,
  BackendOtpSendResponse,
  BackendOtpVerifyResponse,
} from '@/types/auth';

export { ApiError as AuthApiError };

function toAuthResponse(res: BackendAuthResponseDto): AuthResponse {
  return {
    accessToken: res.accessToken,
    refreshToken: res.refreshToken,
    user: {
      id: res.user.number,
      name: res.user.name,
      mobileNumber: res.user.number,
      profileImage: res.user.profileImage,
      isOnline: true,
      unreadCount: 0,
    },
  };
}

/**
 * Phone sign-in. The backend has 2Factor send the code by SMS and check it, so the code is never
 * in any response. A correct code returns a single-use verificationToken, which login or
 * register must present: there is no way to get tokens for a number without its SMS code.
 */
class AuthApi {
  sendOtp(number: string): Promise<BackendOtpSendResponse> {
    return apiClient.post<BackendOtpSendResponse>(
      AUTH_ENDPOINTS.OTP_SEND,
      { number },
      { requiresAuth: false }
    );
  }

  verifyOtp(number: string, otp: string): Promise<BackendOtpVerifyResponse> {
    return apiClient.post<BackendOtpVerifyResponse>(
      AUTH_ENDPOINTS.OTP_VERIFY,
      { number, otp },
      { requiresAuth: false }
    );
  }

  async registerUser(
    number: string,
    name: string,
    verificationToken: string,
    fcmToken?: string | null
  ): Promise<AuthResponse> {
    const token = fcmToken || notificationService.getRegisteredToken() || undefined;
    const res = await apiClient.post<BackendAuthResponseDto>(
      AUTH_ENDPOINTS.USER_REGISTER,
      {
        number,
        name,
        verificationToken,
        ...(token ? { fcmToken: token } : {}),
      },
      { requiresAuth: false }
    );

    if (token) {
      notificationService.syncTokenWithBackend(res.user.number, token);
    }
    return toAuthResponse(res);
  }

  async loginUser(
    number: string,
    verificationToken: string,
    fcmToken?: string | null
  ): Promise<AuthResponse> {
    const token = fcmToken || notificationService.getRegisteredToken() || undefined;
    const res = await apiClient.post<BackendAuthResponseDto>(
      AUTH_ENDPOINTS.USER_LOGIN,
      {
        number,
        verificationToken,
        ...(token ? { fcmToken: token } : {}),
      },
      { requiresAuth: false }
    );

    if (token) {
      notificationService.syncTokenWithBackend(res.user.number, token);
    }
    return toAuthResponse(res);
  }

  async logout(refreshToken: string): Promise<void> {
    await apiClient.revokeSession(refreshToken);
  }
}

export const authApi = new AuthApi();
