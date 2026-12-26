export type AdminRole = 'SUPER_ADMIN' | 'ADMIN' | 'MODERATOR'

export interface AdminUser {
  id: string
  name: string
  email: string
  role: AdminRole
  avatarUrl?: string
  lastLoginAt?: string
  createdAt: string
}

export interface AuthTokens {
  accessToken: string
  refreshToken: string
}

export interface LoginResponse {
  accessToken: string
  refreshToken: string
  admin: AdminUser
}

export interface RefreshTokenResponse {
  accessToken: string
  refreshToken?: string
}

export interface ApiResponse<T = unknown> {
  success: boolean
  message?: string
  data: T
  timestamp?: string
}

export interface ApiError {
  status: number
  message: string
  errors?: Record<string, string[]>
  timestamp?: string
}

export interface PaginationParams {
  page: number
  limit: number
  search?: string
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
  status?: string
}

export interface PaginatedResponse<T> {
  items: T[]
  totalItems: number
  totalPages: number
  currentPage: number
  limit: number
}

export interface BroadcastNotification {
  id: string
  title: string
  body: string
  target: 'ALL' | 'ACTIVE_USERS' | 'INACTIVE_30_DAYS'
  sentAt: string
  sentBy: string
  deliveredCount: number
  readCount: number
  status: 'SENT' | 'SCHEDULED' | 'FAILED'
}

export interface AppConfig {
  maintenanceMode: boolean
  maintenanceMessage: string
  minSupportedAppVersion: string
  forceUpdate: boolean
  features: {
    voiceCalls: boolean
    videoCalls: boolean
    groupChats: boolean
    stories: boolean
    mediaUploadLimitMb: number
    maxGroupMembers: number
  }
  lastUpdatedBy: string
  updatedAt: string
}

export interface AuditLog {
  id: string
  adminId: string
  adminName: string
  adminEmail: string
  action: string
  target: string
  targetId?: string
  details: string
  ipAddress: string
  userAgent: string
  createdAt: string
}

export type HealthStatus = 'HEALTHY' | 'DEGRADED' | 'DOWN'

export interface ActivityCounts {
  newUsers: number
  messages: number
  calls: number
}

export interface DailyActivity extends ActivityCounts {
  /** ISO date (YYYY-MM-DD), server-local day */
  date: string
}

export interface SystemHealth {
  status: HealthStatus
  /** Why the status is not HEALTHY; empty when it is */
  issues: string[]
  database: {
    status: HealthStatus
    latencyMs: number | null
    product: string | null
    version: string | null
  }
  pool: {
    active: number | null
    idle: number | null
    total: number | null
    max: number | null
    waiting: number | null
  }
  jvm: {
    heapUsedMb: number
    heapMaxMb: number
    cpuPercent: number | null
    uptimeSeconds: number
    javaVersion: string
    processors: number
  }
  checkedAt: string
}

/** GET /api/admin/dashboard/stats — every figure is measured by the server. */
export interface DashboardStats {
  rangeDays: number
  generatedAt: string
  totals: { users: number; messages: number; groups: number; calls: number }
  current: ActivityCounts
  previous: ActivityCounts
  onlineUsers: number
  daily: DailyActivity[]
  callOutcomes: { status: string; count: number }[]
  health: SystemHealth
}
