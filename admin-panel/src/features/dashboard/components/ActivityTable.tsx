import React from 'react'
import { formatNumber } from '@/lib/formatters'
import { DailyActivity } from '@/types'
import { ActivityMetric, formatDayLabel } from '../lib/metrics'

interface ActivityTableProps {
  daily: DailyActivity[]
  metric: ActivityMetric
  metricLabel: string
}

/** The chart's data as a table: every value reachable without hovering, newest day first. */
export function ActivityTable({ daily, metric, metricLabel }: ActivityTableProps) {
  const rows = [...daily].reverse()
  return (
    <div className="h-64 overflow-y-auto rounded-xl border border-border">
      <table className="w-full text-sm">
        <caption className="sr-only">{metricLabel} per day</caption>
        <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              Day
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              {metricLabel}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.date} className="border-t border-border">
              <td className="px-3 py-1.5 text-muted-foreground">{formatDayLabel(d.date, 30)}</td>
              <td className="px-3 py-1.5 text-right font-medium tabular-nums">
                {formatNumber(d[metric])}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
