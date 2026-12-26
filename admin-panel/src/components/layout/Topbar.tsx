import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Menu, Search } from 'lucide-react'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { ROUTES } from '@/config/routes'
import { env } from '@/config/env'
import { useCommandPalette, PALETTE_SHORTCUT } from './command-palette/useCommandPalette'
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
  const setPaletteOpen = useCommandPalette((s) => s.setOpen)
  const openPalette = () => setPaletteOpen(true)

  // Generate breadcrumb path
  const pathParts = location.pathname.split('/').filter(Boolean)
  const currentRouteTitle =
    pathParts.length === 0
      ? 'Dashboard'
      : pathParts[0].replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())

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

      {/* Center: opens the command palette (pages and actions) */}
      <div className="hidden lg:flex items-center max-w-md w-full mx-6">
        <button
          type="button"
          onClick={openPalette}
          className="flex h-10 w-full items-center gap-2.5 rounded-full border border-[#E2E8F0] bg-slate-100/80 px-4 text-left text-[length:var(--text-header)] text-[var(--color-text-muted)] transition-colors hover:border-orange-300 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400/40 dark:border-stone-700 dark:bg-stone-800/60 dark:hover:bg-stone-800"
          aria-label={`Search pages and actions (${PALETTE_SHORTCUT})`}
        >
          <Search className="h-4 w-4 text-stone-400" aria-hidden />
          <span className="flex-1">Search pages and actions…</span>
          <kbd className="rounded-md border border-border bg-card px-1.5 py-0.5 font-sans text-[10px] font-medium text-muted-foreground">
            {PALETTE_SHORTCUT}
          </kbd>
        </button>
      </div>

      {/* Right Actions: demo-data badge (mock mode only), search, theme, notifications, profile */}
      <div className="flex items-center gap-2">
        {env.USE_MOCK && (
          <Badge
            variant="outline"
            className="hidden sm:inline-flex bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300 border-orange-200 dark:border-orange-800/60 text-[11px] font-medium rounded-full px-2.5 py-0.5"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500 mr-1.5 animate-pulse" />
            Demo data
          </Badge>
        )}

        <button
          type="button"
          onClick={openPalette}
          className="lg:hidden p-2 rounded-xl text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 transition-colors"
          aria-label="Search pages and actions"
        >
          <Search className="h-4.5 w-4.5" />
        </button>

        <ThemeDropdown />
        <NotificationDropdown />
        <UserDropdown user={user} onLogout={logout} />
      </div>
    </header>
  )
}
