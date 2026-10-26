export const ROUTES = {
  // Auth
  LOGIN: '/login',
  FORGOT_PASSWORD: '/forgot-password',

  // Dashboard & App
  DASHBOARD: '/',
  NOTIFICATIONS: '/notifications',
  APP_CONFIG: '/app-config',
  AUDIT_LOGS: '/audit-logs',
  SETTINGS: '/settings',

  // Error pages
  NOT_FOUND: '/404',
  FORBIDDEN: '/403',
} as const
