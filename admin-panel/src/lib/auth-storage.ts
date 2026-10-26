import { AdminUser } from '@/types'
import { STORAGE_KEYS } from '@/config/constants'

const ACCESS_TOKEN_KEY = STORAGE_KEYS.ACCESS_TOKEN
const REFRESH_TOKEN_KEY = STORAGE_KEYS.REFRESH_TOKEN
const REMEMBER_ME_KEY = 'chatapp_admin_remember_me'
const USER_CACHE_KEY = STORAGE_KEYS.ADMIN_USER

export const authStorage = {
  getAccessToken(): string | null {
    try {
      return localStorage.getItem(ACCESS_TOKEN_KEY)
    } catch {
      return null
    }
  },

  setAccessToken(token: string): void {
    try {
      localStorage.setItem(ACCESS_TOKEN_KEY, token)
    } catch {
      // storage safeguard
    }
  },

  removeAccessToken(): void {
    try {
      localStorage.removeItem(ACCESS_TOKEN_KEY)
    } catch {
      // ignore
    }
  },

  getRefreshToken(): string | null {
    try {
      return localStorage.getItem(REFRESH_TOKEN_KEY)
    } catch {
      return null
    }
  },

  setRefreshToken(token: string): void {
    try {
      localStorage.setItem(REFRESH_TOKEN_KEY, token)
    } catch {
      // storage quota or private browsing safeguard
    }
  },

  removeRefreshToken(): void {
    try {
      localStorage.removeItem(REFRESH_TOKEN_KEY)
    } catch {
      // ignore
    }
  },

  getRememberMe(): boolean {
    try {
      return localStorage.getItem(REMEMBER_ME_KEY) === 'true'
    } catch {
      return false
    }
  },

  setRememberMe(remember: boolean): void {
    try {
      localStorage.setItem(REMEMBER_ME_KEY, remember ? 'true' : 'false')
    } catch {
      // ignore
    }
  },

  getCachedUser(): AdminUser | null {
    try {
      const data = localStorage.getItem(USER_CACHE_KEY)
      return data ? JSON.parse(data) : null
    } catch {
      return null
    }
  },

  setCachedUser(user: AdminUser): void {
    try {
      localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user))
    } catch {
      // ignore
    }
  },

  clearAll(): void {
    try {
      localStorage.removeItem(ACCESS_TOKEN_KEY)
      localStorage.removeItem(REFRESH_TOKEN_KEY)
      localStorage.removeItem(USER_CACHE_KEY)
    } catch {
      // ignore
    }
  },
}
