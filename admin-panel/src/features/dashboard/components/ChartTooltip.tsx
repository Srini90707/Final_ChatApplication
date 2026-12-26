import React from 'react'
import { CHART_COLORS } from '@/config/constants'
import { formatNumber } from '@/lib/formatters'

interface TooltipEntry {
  value?: unknown
}

interface ChartTooltipProps {
  /** Injected by recharts */
  active?: boolean
  payload?: readonly TooltipEntry[]
  label?: unknown
  seriesLabel: string
}

/** Value first (it is what the reader wants), series second, keyed by a short line of its color. */
export function ChartTooltip({ active, payload, label, seriesLabel }: ChartTooltipProps) {
  if (!active || !payload?.length) return null
  const value = Number(payload[0].value ?? 0)

  return (
    <div className="rounded-xl border border-border bg-card px-3 py-2 shadow-soft text-xs">
      <div className="text-muted-foreground">{String(label ?? '')}</div>
      <div className="mt-1 flex items-center gap-2">
        <span
          className="inline-block h-0.5 w-3 rounded-full"
          style={{ backgroundColor: CHART_COLORS.series }}
          aria-hidden
        />
        <span className="text-sm font-bold text-foreground tabular-nums">
          {formatNumber(value)}
        </span>
        <span className="text-muted-foreground">{seriesLabel}</span>
      </div>
    </div>
  )
}
