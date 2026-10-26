import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { QUERY_KEYS } from '@/config/queryKeys'
import { AppConfig } from '@/types'
import { appConfigApi } from '../api/app-config-api'

export function useAppConfig() {
  return useQuery({
    queryKey: QUERY_KEYS.appConfig.current,
    queryFn: () => appConfigApi.getConfig(),
  })
}

export function useUpdateAppConfig() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (config: Partial<AppConfig>) => appConfigApi.updateConfig(config),
    onSuccess: (updated) => {
      queryClient.setQueryData(QUERY_KEYS.appConfig.current, updated)
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.auditLogs.all })
    },
  })
}
