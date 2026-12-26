import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { QUERY_KEYS } from '@/config/queryKeys'
import { isEndpointUnavailable } from '@/lib/error-handler'
import { PaginationParams } from '@/types'
import { auditLogsApi } from '../api/audit-logs-api'

export function useAuditLogs(params: PaginationParams) {
  return useQuery({
    queryKey: QUERY_KEYS.auditLogs.list(params as unknown as Record<string, unknown>),
    queryFn: () => auditLogsApi.getLogs(params),
    // Paging and searching keep the current rows on screen until the next page arrives.
    placeholderData: keepPreviousData,
    retry: (failureCount, error) => !isEndpointUnavailable(error) && failureCount < 1,
  })
}
