import { InternalAxiosRequestConfig } from 'axios'
import { mockStore, MOCK_ADMIN } from '@/lib/mock-data'
import { ApiError, ApiResponse } from '@/types'

/**
 * Handles simulated mock network responses during local mock development.
 */
export async function handleMockRequest(config: InternalAxiosRequestConfig): Promise<InternalAxiosRequestConfig> {
  // Artificial small delay for realistic UX loading states
  await new Promise((resolve) => setTimeout(resolve, 200))

  const url = config.url || ''
  const method = (config.method || 'get').toLowerCase()

  // 1. Auth Login - Pass directly to Spring Boot Backend API
  if (url.includes('/api/admin/auth/login') && method === 'post') {
    return config
  }

  // 2. Auth Refresh
  else if (url.includes('/api/admin/auth/refresh') && method === 'post') {
    const mockResponse: ApiResponse = {
      success: true,
      data: {
        accessToken: 'mock_jwt_refreshed_access_token',
      },
    }
    config.adapter = async () => ({
      data: mockResponse,
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
  }

  // 3. Auth Forgot & Reset Password - Pass directly to Spring Boot Backend API
  else if ((url.includes('/api/admin/auth/forgot-password') || url.includes('/api/admin/auth/reset-password')) && method === 'post') {
    return config
  }

  // 4. Dashboard Stats
  else if (url.includes('/api/admin/dashboard/stats') && method === 'get') {
    const params = config.params || {}
    const stats = mockStore.getDashboardStats(Number(params.days || 7))
    config.adapter = async () => ({
      data: { success: true, data: stats },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
  }


  // 5. Notifications (Broadcasts)
  else if (url.includes('/api/admin/notifications')) {
    if (method === 'get') {
      const notifications = mockStore.getNotifications()
      config.adapter = async () => ({
        data: { success: true, data: notifications },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      })
    } else if (method === 'post') {
      const { title, body, target } = (config.data || {}) as {
        title?: string
        body?: string
        target?: 'ALL' | 'ACTIVE_USERS' | 'INACTIVE_30_DAYS'
      }
      const newNotif = mockStore.sendNotification(
        title || 'Admin Broadcast',
        body || '',
        target || 'ALL'
      )
      config.adapter = async () => ({
        data: { success: true, message: 'Broadcast dispatched successfully', data: newNotif },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      })
    }
  }

  // 6. Auth Change Password
  else if (url.includes('/api/admin/auth/change-password') && method === 'post') {
    config.adapter = async () => ({
      data: { success: true, message: 'Password updated successfully.' },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
  }

  // 7. Auth Logout
  else if (url.includes('/api/admin/auth/logout') && method === 'post') {
    config.adapter = async () => ({
      data: { success: true, message: 'Logged out successfully.' },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
  }

  // 8. App Config Get & Update
  else if (url.includes('/api/admin/config')) {
    if (method === 'get') {
      const conf = mockStore.getAppConfig()
      config.adapter = async () => ({
        data: { success: true, data: conf },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      })
    } else if (method === 'patch' || method === 'put') {
      const conf = mockStore.updateAppConfig(config.data || {})
      config.adapter = async () => ({
        data: { success: true, data: conf },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      })
    }
  }

  // 9. Audit Logs
  else if (url.includes('/api/admin/audit-logs') && method === 'get') {
    const logs = mockStore.getAuditLogs(config.params || { page: 1, limit: 10 })
    config.adapter = async () => ({
      data: { success: true, data: logs },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
  }

  // 10. Fallback safeguard for any admin endpoints in mock mode
  else if (url.includes('/api/admin/')) {
    config.adapter = async () => ({
      data: { success: true, message: 'Mock response OK', data: null },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
  }

  return config
}
