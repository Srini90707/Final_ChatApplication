import { Bell, FileText, LayoutDashboard, LucideIcon, Settings, Sliders } from 'lucide-react'
import { ROUTES } from './routes'

export interface NavItem {
  name: string
  href: string
  icon: LucideIcon
  /** Extra words the command palette matches, e.g. "push" finds Broadcast. */
  keywords?: string
}

/** Single source for the sidebar and the command palette. */
export const NAVIGATION_ITEMS: NavItem[] = [
  {
    name: 'Dashboard',
    href: ROUTES.DASHBOARD,
    icon: LayoutDashboard,
    keywords: 'overview home stats health',
  },
  {
    name: 'Broadcast',
    href: ROUTES.NOTIFICATIONS,
    icon: Bell,
    keywords: 'push notification announce send',
  },
  {
    name: 'App Config',
    href: ROUTES.APP_CONFIG,
    icon: Sliders,
    keywords: 'feature flags maintenance version',
  },
  {
    name: 'Audit Logs',
    href: ROUTES.AUDIT_LOGS,
    icon: FileText,
    keywords: 'history activity security',
  },
  {
    name: 'Settings',
    href: ROUTES.SETTINGS,
    icon: Settings,
    keywords: 'profile password theme account',
  },
]
