export const QUERY_KEYS = {
  auth: {
    me: ['auth', 'me'] as const,
  },
  dashboard: {
    stats: (days?: number) => ['dashboard', 'stats', days] as const,
  },
  notifications: {
    all: ['notifications'] as const,
    history: ['notifications', 'history'] as const,
  },
  appConfig: {
    current: ['appConfig', 'current'] as const,
  },
  auditLogs: {
    all: ['auditLogs'] as const,
    list: (params: Record<string, unknown>) => ['auditLogs', 'list', params] as const,
  },
} as const
