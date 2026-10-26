import { apiClient } from '@/lib/api-client'
import { ApiResponse, AuditLog, PaginatedResponse, PaginationParams } from '@/types'

export const auditLogsApi = {
  getLogs: async (params: PaginationParams): Promise<PaginatedResponse<AuditLog>> => {
    const response = await apiClient.get<ApiResponse<PaginatedResponse<AuditLog>>>('/api/admin/audit-logs', {
      params,
    })
    return response.data.data
  },
}
