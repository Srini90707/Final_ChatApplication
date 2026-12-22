export * from '@/types'

export interface LoginCredentials {
  email: string
  password: string
  rememberMe?: boolean
}

export interface ForgotPasswordCredentials {
  email: string
}

export interface ResetPasswordCredentials {
  email: string
  /** The 6-digit code emailed by POST /api/admin/auth/forgot-password. */
  code: string
  newPassword: string
  confirmPassword?: string
}

export interface ChangePasswordCredentials {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}
