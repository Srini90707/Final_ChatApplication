import { apiClient } from '@/lib/api-client'
import { ApiResponse, LoginResponse } from '@/types'
import { ChangePasswordCredentials, ForgotPasswordCredentials, LoginCredentials, ResetPasswordCredentials } from '../types'

export const authApi = {
  login: async (credentials: LoginCredentials): Promise<LoginResponse> => {
    const response = await apiClient.post<ApiResponse<LoginResponse>>('/api/admin/auth/login', credentials)
    const rawData = (response.data?.data || response.data) as any
    const rawAdmin = rawData?.admin || {}

    return {
      accessToken: rawData.accessToken,
      refreshToken: rawData.refreshToken,
      admin: {
        id: rawAdmin.id || 'adm_1',
        name: rawAdmin.name || 'Admin',
        email: rawAdmin.email || credentials.email,
        role: rawAdmin.role || 'SUPER_ADMIN',
        avatarUrl: rawAdmin.avatarUrl,
        createdAt: rawAdmin.createdAt || new Date().toISOString(),
      },
    }
  },

  forgotPassword: async (credentials: ForgotPasswordCredentials): Promise<string> => {
    const response = await apiClient.post<ApiResponse<{ message: string }>>('/api/admin/auth/forgot-password', credentials)
    return response.data?.message || 'Email verified.'
  },

  resetPassword: async (credentials: ResetPasswordCredentials): Promise<string> => {
    const response = await apiClient.post<ApiResponse<{ message: string }>>('/api/admin/auth/reset-password', credentials)
    return response.data?.message || 'Password reset successfully.'
  },

  changePassword: async (credentials: ChangePasswordCredentials): Promise<string> => {
    const response = await apiClient.post<ApiResponse<{ message: string }>>('/api/admin/auth/change-password', credentials)
    return response.data.message || 'Password changed successfully.'
  },

  logout: async (): Promise<void> => {
    try {
      await apiClient.post('/api/admin/auth/logout')
    } catch {
      // ignore
    }
  },
}
