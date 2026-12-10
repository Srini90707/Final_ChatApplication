import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, Search } from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { ROUTES } from '@/config/routes'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { ThemeDropdown } from './topbar/ThemeDropdown'
import { NotificationDropdown } from './topbar/NotificationDropdown'
import { UserDropdown } from './topbar/UserDropdown'

interface TopbarProps {
  onOpenMobileMenu: () => void
}

export const Topbar: React.FC<TopbarProps> = ({ onOpenMobileMenu }) => {
  const { user, logout } = useAuth()
  const location = useLocation()

  // Generate breadcrumb path
  const pathParts = location.pathname.split('/').filter(Boolean)
  const currentRouteTitle =
    pathParts.length === 0
      ? 'Dashboard'
      : pathParts[0]
          .replace(/-/g, ' ')
          .replace(/\b\w/g, (l) => l.toUpperCase())

  return (
    <header className="sticky top-0 z-30 flex h-14 w-full items-center justify-between border-b border-border/80 bg-background/95 backdrop-blur-md px-4 sm:px-6">
      {/* Left: Mobile trigger & Breadcrumbs */}
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenMobileMenu}
          className="md:hidden p-2 rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition-colors"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2 text-[14px]">
          <Link
            to={ROUTES.DASHBOARD}
            className="text-[#64748B] hover:text-[#172033] dark:hover:text-stone-100 font-medium"
          >
            Admin
          </Link>
          <span className="text-slate-300 dark:text-stone-600">/</span>
          <span className="text-[15px] font-semibold text-[#172033] dark:text-stone-100">
            {currentRouteTitle}
          </span>
        </div>
      </div>

      {/* Center: Global Search Bar */}
      <div className="hidden lg:flex items-center max-w-md w-full mx-6">
        <div className="relative w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
          <Input
            placeholder="Quick search broadcasts, configs, or audit logs..."
            className="pl-9.5 h-10 rounded-full bg-slate-100/80 dark:bg-stone-800/60 border-[#E2E8F0] dark:border-stone-700 text-[length:var(--text-header)] placeholder:text-[var(--color-text-muted)] focus-visible:ring-orange-400/40 focus-visible:border-[#F97316]"
          />
        </div>
      </div>

      {/* Right Actions: Mock Mode, Theme, Notifications, Profile */}
      <div className="flex items-center gap-2">
        <Badge
          variant="outline"
          className="hidden sm:inline-flex bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300 border-orange-200 dark:border-orange-800/60 text-[11px] font-medium rounded-full px-2.5 py-0.5"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-orange-500 mr-1.5 animate-pulse" />
          Mock Mode Active
        </Badge>

        <ThemeDropdown />
        <NotificationDropdown />
        <UserDropdown user={user} onLogout={logout} />
      </div>
    </header>
  )
}
