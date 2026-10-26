import { apiClient } from '@/lib/api-client'
import { ApiResponse, BroadcastNotification } from '@/types'
import { BroadcastFormPayload } from '../types'
import { mockStore } from '@/lib/mock-data'

export const notificationsApi = {
  getNotifications: async (): Promise<BroadcastNotification[]> => {
    try {
      const response = await apiClient.get<ApiResponse<BroadcastNotification[]>>('/api/admin/notifications')
      const items = response.data?.data
      if (Array.isArray(items) && items.length > 0) {
        return items
      }
      return mockStore.getNotifications()
    } catch {
      return mockStore.getNotifications()
    }
  },

  sendBroadcast: async (payload: BroadcastFormPayload): Promise<BroadcastNotification> => {
    const response = await apiClient.post<ApiResponse<BroadcastNotification>>('/api/admin/notifications', payload)
    return response.data?.data
  },
}
