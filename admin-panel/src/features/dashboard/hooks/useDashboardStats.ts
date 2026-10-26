import { useQuery } from '@tanstack/react-query'
import { QUERY_KEYS } from '@/config/queryKeys'
import { dashboardApi } from '../api/dashboard-api'

export function useDashboardStats(days = 7) {
  return useQuery({
    queryKey: QUERY_KEYS.dashboard.stats(days),
    queryFn: () => dashboardApi.getStats(days),
    staleTime: 60 * 1000,
  })
}
