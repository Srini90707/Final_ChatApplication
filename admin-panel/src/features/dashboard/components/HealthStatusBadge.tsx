import React from 'react'
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { HealthStatus } from '@/types'

const STYLES: Record<
  HealthStatus,
  { label: string; icon: typeof CheckCircle2; className: string }
> = {
  HEALTHY: {
    label: 'Operational',
    icon: CheckCircle2,
    className:
      'text-emerald-700 bg-emerald-50 border-emerald-200 dark:text-emerald-400 dark:bg-emerald-950/40 dark:border-emerald-900',
  },
  DEGRADED: {
    label: 'Degraded',
    icon: AlertTriangle,
    className:
      'text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-400 dark:bg-amber-950/40 dark:border-amber-900',
  },
  DOWN: {
    label: 'Down',
    icon: XCircle,
    className:
      'text-rose-700 bg-rose-50 border-rose-200 dark:text-rose-400 dark:bg-rose-950/40 dark:border-rose-900',
  },
}

/** Status is never color alone: every state has its own icon and word. */
export function HealthStatusBadge({
  status,
  className,
}: {
  status: HealthStatus
  className?: string
}) {
  const style = STYLES[status] ?? STYLES.DEGRADED
  const Icon = style.icon
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
        style.className,
        className
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {style.label}
    </span>
  )
}
