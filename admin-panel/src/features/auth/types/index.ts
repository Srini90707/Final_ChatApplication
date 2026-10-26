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
  newPassword: string
  confirmPassword?: string
}

export interface ChangePasswordCredentials {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}
