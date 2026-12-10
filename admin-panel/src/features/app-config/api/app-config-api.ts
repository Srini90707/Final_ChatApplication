import { apiClient } from '@/lib/api-client'
import { mockStore } from '@/lib/mock-data'
import { AppConfig, ApiResponse } from '@/types'

export const appConfigApi = {
  getConfig: async (): Promise<AppConfig> => {
    try {
      const response = await apiClient.get<ApiResponse<AppConfig>>('/api/admin/config')
      return response.data.data
    } catch {
      return mockStore.getAppConfig()
    }
  },

  updateConfig: async (config: Partial<AppConfig>): Promise<AppConfig> => {
    try {
      const response = await apiClient.patch<ApiResponse<AppConfig>>('/api/admin/config', config)
      return response.data.data
    } catch {
      return mockStore.updateAppConfig(config)
    }
  },
}
