import { create } from 'zustand'
import { authStorage } from '@/lib/auth-storage'
import { setupApiClientAuth } from '@/lib/api-client'
import { env } from '@/config/env'
import { MOCK_ADMIN } from '@/lib/mock-seeds'
import { AdminUser } from '@/types'

interface AuthState {
  user: AdminUser | null
  accessToken: string | null
  isAuthenticated: boolean
  isInitialized: boolean
  setAuth: (user: AdminUser, accessToken: string, refreshToken?: string, rememberMe?: boolean) => void
  setAccessToken: (accessToken: string, refreshToken?: string) => void
  setUser: (user: AdminUser) => void
  logout: () => void
  initialize: () => void
}

export const useAuthStore = create<AuthState>((set, get) => {
  // Wire up api client with zustand store
  setupApiClientAuth(
    () => get().accessToken,
    (access, refresh) => get().setAccessToken(access, refresh),
    () => get().logout()
  )

  return {
    user: null,
    accessToken: null,
    isAuthenticated: false,
    isInitialized: false,

    setAuth: (user, accessToken, refreshToken, rememberMe = true) => {
      try {
        sessionStorage.removeItem('chatapp_admin_logged_out')
      } catch {
        // ignore
      }
      authStorage.setRememberMe(rememberMe)
      if (accessToken) {
        authStorage.setAccessToken(accessToken)
      }
      if (refreshToken) {
        authStorage.setRefreshToken(refreshToken)
      }
      authStorage.setCachedUser(user)

      set({
        user,
        accessToken,
        isAuthenticated: true,
        isInitialized: true,
      })
    },

    setAccessToken: (accessToken, refreshToken) => {
      if (accessToken) {
        authStorage.setAccessToken(accessToken)
      }
      if (refreshToken) {
        authStorage.setRefreshToken(refreshToken)
      }
      set({ accessToken, isAuthenticated: true })
    },

    setUser: (user) => {
      authStorage.setCachedUser(user)
      set({ user })
    },

    logout: () => {
      try {
        sessionStorage.setItem('chatapp_admin_logged_out', 'true')
      } catch {
        // ignore
      }
      authStorage.clearAll()
      set({
        user: null,
        accessToken: null,
        isAuthenticated: false,
        isInitialized: true,
      })
    },

    initialize: () => {
      const cachedUser = authStorage.getCachedUser()
      const refreshToken = authStorage.getRefreshToken()
      const storedAccessToken = authStorage.getAccessToken()

      let userLoggedOut = false
      try {
        userLoggedOut = sessionStorage.getItem('chatapp_admin_logged_out') === 'true'
      } catch {
        // ignore
      }

      if (cachedUser && (storedAccessToken || refreshToken)) {
        // Recover session from cache
        set({
          user: cachedUser,
          accessToken: storedAccessToken || 'restored_session_token',
          isAuthenticated: true,
          isInitialized: true,
        })
      } else if (env.USE_MOCK && !userLoggedOut) {
        // In mock mode, if user did not explicitly log out, auto-seed session
        authStorage.setAccessToken('mock_jwt_access_token_header_payload_signature')
        authStorage.setRefreshToken('mock_jwt_refresh_token_secure_string')
        authStorage.setCachedUser(MOCK_ADMIN)
        set({
          user: MOCK_ADMIN,
          accessToken: 'mock_jwt_access_token_header_payload_signature',
          isAuthenticated: true,
          isInitialized: true,
        })
      } else {
        set({
          user: null,
          accessToken: null,
          isAuthenticated: false,
          isInitialized: true,
        })
      }
    },
  }
})
