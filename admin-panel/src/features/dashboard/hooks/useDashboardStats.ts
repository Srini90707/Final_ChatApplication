import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { QUERY_KEYS } from '@/config/queryKeys'
import { dashboardApi } from '../api/dashboard-api'

/** How often live figures refresh while the dashboard is visible. */
export const DASHBOARD_REFRESH_MS = 30_000

export function useDashboardStats(days: number, autoRefresh = true) {
  return useQuery({
    queryKey: QUERY_KEYS.dashboard.stats(days),
    queryFn: () => dashboardApi.getStats(days),
    staleTime: 15_000,
    // Changing the range keeps the previous charts on screen (dimmed) until the new data arrives.
    placeholderData: keepPreviousData,
    refetchInterval: autoRefresh ? DASHBOARD_REFRESH_MS : false,
    // Polling pauses in background tabs; coming back refreshes at once.
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  })
}
