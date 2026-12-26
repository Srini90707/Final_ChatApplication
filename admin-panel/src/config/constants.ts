export const APP_NAME = 'ChatApp Admin'
export const APP_VERSION = '1.0.0'

export const STORAGE_KEYS = {
  ACCESS_TOKEN: 'chatapp_admin_access_token',
  REFRESH_TOKEN: 'chatapp_admin_refresh_token',
  ADMIN_USER: 'chatapp_admin_user',
  THEME: 'chatapp_admin_theme',
} as const

export const CHART_COLORS = {
  /**
   * Single-series marks (lines, bars). orange-600: passes the palette checks on both the light
   * card (#FFFFFF) and the dark card (#292524); orange-500 is too light for the dark band.
   */
  series: '#EA580C',
  primary: '#F97316',
  secondary: '#FDBA74',
  tertiary: '#FED7AA',
  grid: '#F1E7DD',
} as const

export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  ADMIN: 'ADMIN',
  MODERATOR: 'MODERATOR',
} as const

export const DEFAULT_PAGE_SIZE = 10
export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const

export const AUDIT_ACTION_TYPE = {
  CREATE: 'CREATE',
  UPDATE: 'UPDATE',
  DELETE: 'DELETE',
} as const
