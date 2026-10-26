export * from '@/types'

export interface BroadcastFormPayload {
  title: string
  body: string
  target: 'ALL' | 'ACTIVE_USERS' | 'INACTIVE_30_DAYS'
}
