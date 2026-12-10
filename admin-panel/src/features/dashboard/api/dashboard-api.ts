import { apiClient } from '@/lib/api-client'
import { mockStore } from '@/lib/mock-data'
import { ApiResponse, DashboardStats } from '@/types'

export const dashboardApi = {
  getStats: async (days = 7): Promise<DashboardStats> => {
    try {
      const response = await apiClient.get<ApiResponse<DashboardStats>>('/api/admin/dashboard/stats', {
        params: { days },
      })
      return response.data.data
    } catch {
      return mockStore.getDashboardStats(days)
    }
  },
}
