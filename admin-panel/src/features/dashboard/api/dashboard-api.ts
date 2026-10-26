import { apiClient } from '@/lib/api-client'
import { ApiResponse, DashboardStats } from '@/types'

export const dashboardApi = {
  getStats: async (days = 7): Promise<DashboardStats> => {
    const response = await apiClient.get<ApiResponse<DashboardStats>>('/api/admin/dashboard/stats', {
      params: { days },
    })
    return response.data.data
  },
}
