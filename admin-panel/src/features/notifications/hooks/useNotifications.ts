import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { QUERY_KEYS } from '@/config/queryKeys'
import { notificationsApi } from '../api/notifications-api'
import { BroadcastFormPayload } from '../types'

export function useNotifications() {
  return useQuery({
    queryKey: QUERY_KEYS.notifications.all,
    queryFn: () => notificationsApi.getNotifications(),
  })
}

export function useSendBroadcast() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: BroadcastFormPayload) => notificationsApi.sendBroadcast(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notifications.all })
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.auditLogs.all })
    },
  })
}
