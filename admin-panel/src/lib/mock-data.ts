import {
  AppConfig,
  AuditLog,
  BroadcastNotification,
  DashboardStats,
  PaginatedResponse,
  PaginationParams,
} from '@/types'
import {
  MOCK_ADMIN,
  INITIAL_NOTIFICATIONS,
  INITIAL_APP_CONFIG,
  INITIAL_AUDIT_LOGS,
} from './mock-seeds'

export { MOCK_ADMIN }

class MockStore {
  private notifications: BroadcastNotification[] = []
  private appConfig: AppConfig = INITIAL_APP_CONFIG
  private auditLogs: AuditLog[] = []

  constructor() {
    this.load()
  }

  private load() {
    try {
      const savedNotifs = localStorage.getItem('mock_chat_notifications')
      this.notifications = savedNotifs ? JSON.parse(savedNotifs) : INITIAL_NOTIFICATIONS

      const savedConfig = localStorage.getItem('mock_chat_config')
      this.appConfig = savedConfig ? JSON.parse(savedConfig) : INITIAL_APP_CONFIG

      const savedLogs = localStorage.getItem('mock_chat_audit_logs')
      this.auditLogs = savedLogs ? JSON.parse(savedLogs) : INITIAL_AUDIT_LOGS
    } catch {
      this.notifications = INITIAL_NOTIFICATIONS
      this.appConfig = INITIAL_APP_CONFIG
      this.auditLogs = INITIAL_AUDIT_LOGS
    }
  }

  private save() {
    try {
      localStorage.setItem('mock_chat_notifications', JSON.stringify(this.notifications))
      localStorage.setItem('mock_chat_config', JSON.stringify(this.appConfig))
      localStorage.setItem('mock_chat_audit_logs', JSON.stringify(this.auditLogs))
    } catch {
      // Storage safeguard
    }
  }

  public recordAuditLog(action: string, target: string, details: string, targetId?: string) {
    const log: AuditLog = {
      id: `aud_${Date.now()}`,
      adminId: MOCK_ADMIN.id,
      adminName: MOCK_ADMIN.name,
      adminEmail: MOCK_ADMIN.email,
      action,
      target,
      targetId,
      details,
      ipAddress: '127.0.0.1 (Local Admin Session)',
      userAgent: navigator.userAgent,
      createdAt: new Date().toISOString(),
    }
    this.auditLogs.unshift(log)
    this.save()
  }

  public getDashboardStats(_days = 7): DashboardStats {
    return {
      systemHealth: {
        apiStatus: 'HEALTHY',
        dbStatus: 'HEALTHY',
        lastBackup: 'Today at 03:00 AM UTC',
        apiLatencyMs: 38,
        cpuUsage: 24,
        memoryUsage: 48,
      },
    }
  }

  public getNotifications(): BroadcastNotification[] {
    return this.notifications
  }

  public sendNotification(
    title: string,
    body: string,
    target: BroadcastNotification['target']
  ): BroadcastNotification {
    const notif: BroadcastNotification = {
      id: `notif_${Date.now()}`,
      title,
      body,
      target,
      sentAt: new Date().toISOString(),
      sentBy: MOCK_ADMIN.name,
      deliveredCount: target === 'ALL' ? 14820 : target === 'ACTIVE_USERS' ? 8400 : 2300,
      readCount: 0,
      status: 'SENT',
    }
    this.notifications.unshift(notif)
    this.recordAuditLog('BROADCAST_SENT', `Target: ${target}`, `Title: ${title}`)
    this.save()
    return notif
  }

  public getAppConfig(): AppConfig {
    return this.appConfig
  }

  public updateAppConfig(config: Partial<AppConfig>): AppConfig {
    this.appConfig = {
      ...this.appConfig,
      ...config,
      lastUpdatedBy: MOCK_ADMIN.name,
      updatedAt: new Date().toISOString(),
    }
    this.recordAuditLog(
      'APP_CONFIG_UPDATE',
      'Global App Config',
      'Updated app configuration flags & maintenance settings.'
    )
    this.save()
    return this.appConfig
  }

  public getAuditLogs(params: PaginationParams): PaginatedResponse<AuditLog> {
    let filtered = [...this.auditLogs]

    if (params.search) {
      const q = params.search.toLowerCase()
      filtered = filtered.filter(
        (l) =>
          l.adminName.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q) ||
          l.target.toLowerCase().includes(q) ||
          l.details.toLowerCase().includes(q)
      )
    }

    const totalItems = filtered.length
    const page = params.page || 1
    const limit = params.limit || 10
    const totalPages = Math.ceil(totalItems / limit) || 1
    const start = (page - 1) * limit
    const items = filtered.slice(start, start + limit)

    return {
      items,
      totalItems,
      totalPages,
      currentPage: page,
      limit,
    }
  }
}

export const mockStore = new MockStore()
