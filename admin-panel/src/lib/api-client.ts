import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios'
import { env } from '@/config/env'
import { authStorage } from '@/lib/auth-storage'
import { ApiResponse, ApiError } from '@/types'
import { handleMockRequest } from './mock-adapter'
export { parseApiError } from './error-handler'

export const apiClient = axios.create({
  baseURL: env.API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
})

let getAccessTokenFn: () => string | null = () => null
let setTokensFn: (access: string, refresh?: string) => void = () => {}
let logoutFn: () => void = () => {}

export const setupApiClientAuth = (
  getAccessToken: () => string | null,
  setTokens: (access: string, refresh?: string) => void,
  logout: () => void
): void => {
  getAccessTokenFn = getAccessToken
  setTokensFn = setTokens
  logoutFn = logout
}

// Attach Authorization Bearer token to authenticated outgoing API endpoints
apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const isAuthEndpoint =
    config.url?.includes('/api/admin/auth/login') ||
    config.url?.includes('/api/admin/auth/reset-password')

  if (!isAuthEndpoint) {
    const token = getAccessTokenFn() || authStorage.getAccessToken()
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`
    }
  }
  return config
})

// Simulated mock mode
if (env.USE_MOCK) {
  apiClient.interceptors.request.use(handleMockRequest)
}

// 401 token refresh queue
let isRefreshing = false
let failedQueue: Array<{
  resolve: (value?: unknown) => void
  reject: (reason?: unknown) => void
}> = []

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error)
    } else {
      prom.resolve(token)
    }
  })
  failedQueue = []
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiError>) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean }

    if (error.response?.status === 401 && !originalRequest._retry) {
      if (
        originalRequest.url?.includes('/api/admin/auth/login') ||
        originalRequest.url?.includes('/api/admin/auth/refresh')
      ) {
        return Promise.reject(error)
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject })
        })
          .then((token) => {
            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${token}`
            }
            return apiClient(originalRequest)
          })
          .catch((err) => Promise.reject(err))
      }

      originalRequest._retry = true
      isRefreshing = true

      const storedRefreshToken = authStorage.getRefreshToken()
      if (!storedRefreshToken) {
        isRefreshing = false
        if (!env.USE_MOCK) {
          logoutFn()
        }
        return Promise.reject(error)
      }

      try {
        const response = await axios.post<ApiResponse<{ accessToken: string }>>(
          `${env.API_BASE_URL}/api/admin/auth/refresh`,
          { refreshToken: storedRefreshToken }
        )

        const newAccessToken = response.data.data.accessToken
        setTokensFn(newAccessToken)
        processQueue(null, newAccessToken)

        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`
        }

        return apiClient(originalRequest)
      } catch (refreshErr) {
        processQueue(refreshErr, null)
        if (!env.USE_MOCK) {
          logoutFn()
        }
        return Promise.reject(refreshErr)
      } finally {
        isRefreshing = false
      }
    }

    return Promise.reject(error)
  }
)
