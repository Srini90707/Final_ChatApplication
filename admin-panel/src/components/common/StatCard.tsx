import React from 'react'
import { ArrowDownRight, ArrowUpRight, LucideIcon } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface StatCardProps {
  title: string
  value: string | number
  trend?: number
  trendLabel?: string
  trendInverted?: boolean
  icon: LucideIcon
  iconColor?: string
  iconBg?: string
  description?: string
  className?: string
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
  className,
}: StatCardProps) {
  // If inverted, negative trend is good (e.g., latency decrease)
  const isGood =
    trend !== undefined && (trendInverted ? trend <= 0 : trend >= 0)
  const isNeutral = trend === undefined || trend === 0

  return (
    <Card
      className={cn(
        'p-6 h-full flex flex-col justify-between rounded-2xl border border-border bg-card shadow-soft hover:shadow-soft-hover hover:-translate-y-0.5 transition-all duration-200',
        className
      )}
    >
      <div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-stone-500 dark:text-stone-400">{title}</span>
          <div
            className={cn(
              'w-11 h-11 shrink-0 rounded-xl flex items-center justify-center transition-colors',
              iconBg
            )}
          >
            <Icon className={cn('w-5 h-5', iconColor)} strokeWidth={1.75} />
          </div>
        </div>

        <div className="mt-3 flex items-baseline gap-2">
          <span className="text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
            {value}
          </span>
        </div>
      </div>

      {(trend !== undefined || description) && (
        <div className="mt-4 flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
          {trend !== undefined && (
            <span
              className={cn(
                'inline-flex items-center font-semibold rounded-full px-2 py-0.5 text-[11px]',
                isNeutral
                  ? 'text-stone-600 bg-stone-100 dark:text-stone-400 dark:bg-stone-800'
                  : isGood
                  ? 'text-emerald-700 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-950/40 border border-emerald-200/60'
                  : 'text-rose-700 bg-rose-50 dark:text-rose-400 dark:bg-rose-950/40 border border-rose-200/60'
              )}
            >
              {trend > 0 ? (
                <ArrowUpRight className="w-3.5 h-3.5 mr-0.5 inline" />
              ) : trend < 0 ? (
                <ArrowDownRight className="w-3.5 h-3.5 mr-0.5 inline" />
              ) : null}
              {trend > 0 ? `+${trend}%` : `${trend}%`}
            </span>
          )}
          <span className="truncate">{trend !== undefined ? trendLabel : description}</span>
        </div>
      )}
    </Card>
  )
}
