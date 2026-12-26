import { apiClient } from '@/lib/api-client'
import { ApiResponse, DashboardStats } from '@/types'

export interface DashboardSnapshot {
  stats: DashboardStats
  /** Browser-measured round trip of this request: what the admin actually experiences. */
  roundTripMs: number
}

export const dashboardApi = {
  /**
   * Real server figures only. Errors propagate so the page can show them; demo data comes solely
   * from mock mode (VITE_USE_MOCK), never as a silent fallback for a failing server.
   */
  getStats: async (days: number): Promise<DashboardSnapshot> => {
    const started = performance.now()
    const response = await apiClient.get<ApiResponse<DashboardStats>>(
      '/api/admin/dashboard/stats',
      {
        params: { days },
      }
    )
    return { stats: response.data.data, roundTripMs: Math.round(performance.now() - started) }
  },
}
