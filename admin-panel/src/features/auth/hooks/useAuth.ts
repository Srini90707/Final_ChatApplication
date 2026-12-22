import { useMutation } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { ROUTES } from '@/config/routes'
import { parseApiError } from '@/lib/api-client'
import { authApi } from '../api/auth-api'
import { useAuthStore } from '../store/useAuthStore'
import { ChangePasswordCredentials, ForgotPasswordCredentials, LoginCredentials, ResetPasswordCredentials } from '../types'

export function useAuth() {
  const navigate = useNavigate()
  const { user, isAuthenticated, isInitialized, setAuth, logout: storeLogout } = useAuthStore()

  const loginMutation = useMutation({
    mutationFn: (credentials: LoginCredentials) => authApi.login(credentials),
    onSuccess: (data, variables) => {
      setAuth(data.admin, data.accessToken, data.refreshToken, variables.rememberMe)
      navigate(ROUTES.DASHBOARD, { replace: true })
    },
  })

  const forgotPasswordMutation = useMutation({
    mutationFn: (credentials: ForgotPasswordCredentials) => authApi.forgotPassword(credentials),
  })

  const resetPasswordMutation = useMutation({
    mutationFn: (credentials: ResetPasswordCredentials) => authApi.resetPassword(credentials),
  })

  const changePasswordMutation = useMutation({
    mutationFn: (credentials: ChangePasswordCredentials) => authApi.changePassword(credentials),
    // The server signs out every session (this one too) when the password changes.
    onSuccess: () => {
      storeLogout()
      navigate(ROUTES.LOGIN, { replace: true })
    },
  })

  const handleLogout = async () => {
    try {
      await authApi.logout()
    } finally {
      storeLogout()
      navigate(ROUTES.LOGIN, { replace: true })
    }
  }

  return {
    user,
    isAuthenticated,
    isInitialized,
    login: loginMutation.mutateAsync,
    isLoggingIn: loginMutation.isPending,
    loginError: loginMutation.error ? parseApiError(loginMutation.error) : null,
    forgotPassword: forgotPasswordMutation.mutateAsync,
    isSubmittingForgot: forgotPasswordMutation.isPending,
    forgotPasswordError: forgotPasswordMutation.error ? parseApiError(forgotPasswordMutation.error) : null,
    resetPassword: resetPasswordMutation.mutateAsync,
    isResettingPassword: resetPasswordMutation.isPending,
    resetPasswordError: resetPasswordMutation.error ? parseApiError(resetPasswordMutation.error) : null,
    changePassword: changePasswordMutation.mutateAsync,
    isChangingPassword: changePasswordMutation.isPending,
    logout: handleLogout,
  }
}
