import React from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Bell, CheckCircle2, Send } from 'lucide-react'
import { ROUTES } from '@/config/routes'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useDashboardStats } from '@/features/dashboard/hooks/useDashboardStats'
import { DEFAULT_RANGE_DAYS } from '@/features/dashboard/lib/metrics'
import { useNotifications } from '@/features/notifications/hooks/useNotifications'
import { formatRelativeTime } from '@/lib/formatters'
import { sanitizeSnippet } from '@/lib/sanitize'

const RECENT_BROADCASTS = 3

/**
 * Real events only: server health problems, then the latest broadcasts. The dot appears only
 * when something needs attention (it used to be permanent, over a made-up backup message).
 */
export const NotificationDropdown: React.FC = () => {
  // Shares the dashboard's cached default-range query: no extra polling from the top bar.
  const { data: snapshot } = useDashboardStats(DEFAULT_RANGE_DAYS, false)
  const { data: broadcasts = [] } = useNotifications()
  const health = snapshot?.stats.health
  const needsAttention = Boolean(health && health.status !== 'HEALTHY')
  const recent = broadcasts.slice(0, RECENT_BROADCASTS)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="p-2 rounded-xl text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 transition-colors relative"
        aria-label={needsAttention ? 'Notifications: server needs attention' : 'Notifications'}
      >
        <Bell className="h-4.5 w-4.5" />
        {needsAttention && (
          <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-background" />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="right" className="w-80 p-2">
        <div className="px-2 py-1.5 text-xs font-semibold text-foreground">Notifications</div>
        <DropdownMenuSeparator />

        {health && (
          <div className="flex items-start gap-2 rounded-lg p-2 text-xs">
            {needsAttention ? (
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" aria-hidden />
            ) : (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden />
            )}
            <div>
              <div className="font-semibold text-foreground">
                {needsAttention ? 'Server needs attention' : 'All systems operational'}
              </div>
              {health.issues.map((issue) => (
                <p key={issue} className="mt-0.5 text-muted-foreground">
                  {issue}
                </p>
              ))}
            </div>
          </div>
        )}

        {recent.map((b) => (
          <Link
            key={b.id}
            to={ROUTES.NOTIFICATIONS}
            className="flex items-start gap-2 rounded-lg p-2 text-xs hover:bg-stone-50 dark:hover:bg-stone-800"
          >
            <Send className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-500" aria-hidden />
            <div className="min-w-0">
              <div className="truncate font-semibold text-foreground">
                {sanitizeSnippet(b.title, 48)}
              </div>
              <span className="text-[10px] text-muted-foreground">
                Broadcast · {formatRelativeTime(b.sentAt)}
              </span>
            </div>
          </Link>
        ))}

        {!health && recent.length === 0 && (
          <p className="px-2 py-4 text-center text-xs text-muted-foreground">Nothing new.</p>
        )}

        <DropdownMenuSeparator />
        <Link
          to={ROUTES.NOTIFICATIONS}
          className="flex items-center justify-center gap-1 p-1.5 text-xs font-medium text-orange-600 hover:text-orange-700"
        >
          Open broadcast history
        </Link>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
