import React from 'react'
import { cn } from '@/lib/utils'
import { HealthStatus } from '@/types'

interface HealthTileProps {
  label: string
  value: string
  hint?: string
  status?: HealthStatus
}

export function HealthTile({ label, value, hint, status }: HealthTileProps) {
  return (
    <div className="rounded-xl border border-border bg-muted/40 p-3">
      <div className="text-xs text-muted-foreground truncate">{label}</div>
      <div
        className={cn(
          'mt-1 text-base font-bold tabular-nums text-foreground',
          status === 'DOWN' && 'text-rose-600 dark:text-rose-400',
          status === 'DEGRADED' && 'text-amber-600 dark:text-amber-400'
        )}
      >
        {value}
      </div>
      {hint && <div className="mt-0.5 text-[11px] text-muted-foreground truncate">{hint}</div>}
    </div>
  )
}

interface HealthMeterProps {
  label: string
  /** 0–100, or null when unknown */
  percent: number | null
  detail: string
}

/** Usage bar. Turns amber from 75% and red from 90%, with the percentage always written out. */
export function HealthMeter({ label, percent, detail }: HealthMeterProps) {
  const tone =
    percent === null
      ? 'bg-stone-300 dark:bg-stone-600'
      : percent >= 90
        ? 'bg-rose-500'
        : percent >= 75
          ? 'bg-amber-500'
          : 'bg-orange-500'
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold tabular-nums text-foreground">
          {percent === null ? detail : `${percent}% · ${detail}`}
        </span>
      </div>
      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? undefined}
        aria-valuetext={percent === null ? detail : `${percent}%, ${detail}`}
      >
        <div
          className={cn('h-full rounded-full transition-all duration-500', tone)}
          style={{ width: `${percent ?? 0}%` }}
        />
      </div>
    </div>
  )
}
