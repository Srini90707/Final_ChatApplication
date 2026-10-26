import { apiClient } from '@/lib/api-client'
import { AppConfig, ApiResponse } from '@/types'

export const appConfigApi = {
  getConfig: async (): Promise<AppConfig> => {
    const response = await apiClient.get<ApiResponse<AppConfig>>('/api/admin/config')
    return response.data.data
  },

  updateConfig: async (config: Partial<AppConfig>): Promise<AppConfig> => {
    const response = await apiClient.patch<ApiResponse<AppConfig>>('/api/admin/config', config)
    return response.data.data
  },
}
