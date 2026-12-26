import React from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownRight, ArrowUpRight, LucideIcon } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface StatCardProps {
  title: string
  value: string | number
  /** Percent change. `null` means there was nothing to compare with: shown as "New". */
  trend?: number | null
  trendLabel?: string
  trendInverted?: boolean
  icon: LucideIcon
  iconColor?: string
  iconBg?: string
  description?: string
  /** Makes the whole card a link to the page with the details. */
  href?: string
  /** Live indicator (pulsing dot) for figures measured right now. */
  live?: boolean
  className?: string
}

function TrendPill({ trend, inverted }: { trend: number | null; inverted: boolean }) {
  const neutral = trend === null || trend === 0
  const good = trend !== null && (inverted ? trend < 0 : trend > 0)
  return (
    <span
      className={cn(
        'inline-flex items-center font-semibold rounded-full px-2 py-0.5 text-[11px] tabular-nums',
        neutral
          ? 'text-stone-600 bg-stone-100 dark:text-stone-300 dark:bg-stone-800'
          : good
            ? 'text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/40 border border-emerald-200/60'
            : 'text-rose-700 bg-rose-50 dark:text-rose-400 dark:bg-rose-950/40 border border-rose-200/60'
      )}
    >
      {trend !== null && trend > 0 && (
        <ArrowUpRight className="w-3.5 h-3.5 mr-0.5 inline" aria-hidden />
      )}
      {trend !== null && trend < 0 && (
        <ArrowDownRight className="w-3.5 h-3.5 mr-0.5 inline" aria-hidden />
      )}
      {trend === null ? 'New' : trend > 0 ? `+${trend}%` : `${trend}%`}
    </span>
  )
}

export function StatCard({
  title,
  value,
  trend,
  trendLabel = 'vs last period',
  trendInverted = false,
  icon: Icon,
  iconColor = 'text-orange-500',
  iconBg = 'bg-orange-50 dark:bg-orange-950/50',
  description,
  href,
  live = false,
  className,
}: StatCardProps) {
  const hasTrend = trend !== undefined
  const card = (
    <Card
      className={cn(
        'p-6 h-full flex flex-col justify-between rounded-2xl border border-border bg-card shadow-soft transition-all duration-200',
        href &&
          'hover:shadow-soft-hover hover:-translate-y-0.5 hover:border-orange-200 dark:hover:border-orange-900',
        className
      )}
    >
      <div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-stone-500 dark:text-stone-400 flex items-center gap-1.5">
            {live && (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden />
            )}
            {title}
          </span>
          <div
            className={cn('w-11 h-11 shrink-0 rounded-xl flex items-center justify-center', iconBg)}
          >
            <Icon className={cn('w-5 h-5', iconColor)} strokeWidth={1.75} aria-hidden />
          </div>
        </div>
        <div className="mt-3 text-3xl font-bold tracking-tight tabular-nums text-stone-900 dark:text-stone-100">
          {value}
        </div>
      </div>

      {(hasTrend || description) && (
        <div className="mt-4 flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
          {hasTrend && <TrendPill trend={trend} inverted={trendInverted} />}
          <span className="truncate">{hasTrend ? trendLabel : description}</span>
        </div>
      )}
      {hasTrend && description && (
        <p className="mt-1.5 text-xs text-muted-foreground truncate">{description}</p>
      )}
    </Card>
  )

  if (!href) return card
  return (
    <Link
      to={href}
      className="block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/50"
    >
      {card}
    </Link>
  )
}
