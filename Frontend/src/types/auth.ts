import { User } from './user';

export interface SendOtpResponse {
  success: boolean;
  message: string;
  mobileNumber: string;
  /** Seconds before another code may be requested. */
  cooldownSeconds: number;
  /** Seconds the code stays valid. */
  expiresInSeconds?: number;
}

/** Backend answer to POST /otp/send (the code itself is only ever in the SMS). */
export interface BackendOtpSendResponse {
  success: boolean;
  message: string;
  number: string;
  cooldownSeconds: number;
  expiresInSeconds: number;
}

/** Backend answer to a correct code: a single-use proof to pass to /user/login or /user/register. */
export interface BackendOtpVerifyResponse {
  verified: boolean;
  number: string;
  verificationToken: string;
  expiresInSeconds: number;
  userExists: boolean;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken?: string;
  user: User;
}

export interface BackendUserDto {
  number: string;
  name: string;
  profileImage?: string;
}

export interface BackendAuthResponseDto {
  user: BackendUserDto;
  accessToken: string;
  refreshToken?: string;
  tokenType?: string;
}

export interface BackendJwtResponseDto {
  accessToken: string;
  refreshToken: string;
  tokenType?: string;
}

export interface AuthState {
  isAuthenticated: boolean;
  isLoading: boolean;
  user: User | null;
  accessToken: string | null;
}
