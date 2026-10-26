import { useQuery } from '@tanstack/react-query'
import { QUERY_KEYS } from '@/config/queryKeys'
import { PaginationParams } from '@/types'
import { auditLogsApi } from '../api/audit-logs-api'

export function useAuditLogs(params: PaginationParams) {
  return useQuery({
    queryKey: QUERY_KEYS.auditLogs.list(params as unknown as Record<string, unknown>),
    queryFn: () => auditLogsApi.getLogs(params),
  })
}
