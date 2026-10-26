import {
  AdminUser,
  AppConfig,
  AuditLog,
  BroadcastNotification,
} from '@/types'

export const MOCK_ADMIN: AdminUser = {
  id: 'adm_1',
  name: 'Naru Srinivasa',
  email: 'admin@chatapp.io',
  role: 'SUPER_ADMIN',
  avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  lastLoginAt: new Date().toISOString(),
  createdAt: '2025-01-01T00:00:00Z',
}

export const INITIAL_NOTIFICATIONS: BroadcastNotification[] = [
  {
    id: 'notif_1',
    title: 'ChatApp v2.4.1 is now live!',
    body: 'We have updated our voice call quality and added end-to-end status delivery receipts. Update now for the best experience!',
    target: 'ALL',
    sentAt: '2025-10-14T10:00:00Z',
    sentBy: 'Naru Srinivasa',
    deliveredCount: 14250,
    readCount: 11840,
    status: 'SENT',
  },
  {
    id: 'notif_2',
    title: 'Scheduled System Maintenance Notice',
    body: 'We will be performing a quick database optimization on Sunday between 02:00 AM - 02:30 AM IST. Messaging may experience brief latency.',
    target: 'ACTIVE_USERS',
    sentAt: '2025-10-11T16:30:00Z',
    sentBy: 'Naru Srinivasa',
    deliveredCount: 8900,
    readCount: 7420,
    status: 'SENT',
  },
]

export const INITIAL_APP_CONFIG: AppConfig = {
  maintenanceMode: false,
  maintenanceMessage:
    'ChatApp is undergoing scheduled maintenance to bring you faster speeds. We will be back shortly!',
  minSupportedAppVersion: '2.3.0',
  forceUpdate: false,
  features: {
    voiceCalls: true,
    videoCalls: true,
    groupChats: true,
    stories: true,
    mediaUploadLimitMb: 50,
    maxGroupMembers: 500,
  },
  lastUpdatedBy: 'Naru Srinivasa',
  updatedAt: new Date().toISOString(),
}

export const INITIAL_AUDIT_LOGS: AuditLog[] = [
  {
    id: 'aud_1',
    adminId: 'adm_1',
    adminName: 'Naru Srinivasa',
    adminEmail: 'admin@chatapp.io',
    action: 'BROADCAST_SENT',
    target: 'All Registered Users',
    details: 'Sent broadcast announcement "ChatApp v2.4.1 is now live!".',
    ipAddress: '103.25.14.88',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0',
    createdAt: '2025-10-14T10:00:00Z',
  },
  {
    id: 'aud_2',
    adminId: 'adm_1',
    adminName: 'Naru Srinivasa',
    adminEmail: 'admin@chatapp.io',
    action: 'CONFIG_UPDATE',
    target: 'System Feature Flags',
    details: 'Updated media upload limit to 50MB and enabled stories flag.',
    ipAddress: '103.25.14.88',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0',
    createdAt: '2025-10-15T09:15:00Z',
  },
]
