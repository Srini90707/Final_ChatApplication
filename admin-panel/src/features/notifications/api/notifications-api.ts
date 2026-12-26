import { apiClient } from '@/lib/api-client'
import { ApiResponse, BroadcastNotification } from '@/types'
import { BroadcastFormPayload } from '../types'

export const notificationsApi = {
  /** The server's history as is: an empty list means nothing was sent, not "show samples". */
  getNotifications: async (): Promise<BroadcastNotification[]> => {
    const response = await apiClient.get<ApiResponse<BroadcastNotification[]>>(
      '/api/admin/notifications'
    )
    const items = response.data?.data
    return Array.isArray(items) ? items : []
  },

  sendBroadcast: async (payload: BroadcastFormPayload): Promise<BroadcastNotification> => {
    const response = await apiClient.post<ApiResponse<BroadcastNotification>>(
      '/api/admin/notifications',
      payload
    )
    return response.data?.data
  },
}
