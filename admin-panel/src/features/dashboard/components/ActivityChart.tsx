import React, { useMemo, useState } from 'react'
import { TrendingUp, Table2, LineChart } from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { SectionCard } from '@/components/common/SectionCard'
import { SegmentedControl } from '@/components/common/SegmentedControl'
import { Button } from '@/components/ui/button'
import { CHART_COLORS } from '@/config/constants'
import { formatCompactNumber, formatNumber } from '@/lib/formatters'
import { DailyActivity } from '@/types'
import { ActivityMetric, formatDayLabel } from '../lib/metrics'
import { ActivityTable } from './ActivityTable'
import { ChartTooltip } from './ChartTooltip'

export const METRIC_OPTIONS = [
  { value: 'messages', label: 'Messages' },
  { value: 'newUsers', label: 'New users' },
  { value: 'calls', label: 'Calls' },
] as const satisfies readonly { value: ActivityMetric; label: string }[]

const AXIS_TICK = { fill: 'hsl(var(--muted-foreground))', fontSize: 11 }

interface ActivityChartProps {
  daily: DailyActivity[]
  rangeDays: number
}

/** One measure at a time (their scales differ by orders of magnitude: never two y-axes). */
export function ActivityChart({ daily, rangeDays }: ActivityChartProps) {
  const [metric, setMetric] = useState<ActivityMetric>('messages')
  const [showTable, setShowTable] = useState(false)
  const label = METRIC_OPTIONS.find((o) => o.value === metric)?.label ?? ''

  const summary = useMemo(() => {
    const total = daily.reduce((acc, d) => acc + d[metric], 0)
    const peak = daily.reduce((best, d) => (d[metric] > best[metric] ? d : best), daily[0])
    return { total, peak, average: daily.length ? Math.round(total / daily.length) : 0 }
  }, [daily, metric])

  const data = useMemo(
    () => daily.map((d) => ({ ...d, label: formatDayLabel(d.date, rangeDays) })),
    [daily, rangeDays]
  )

  return (
    <SectionCard
      title="Activity"
      description={`${label} per day`}
      icon={TrendingUp}
      className="h-full"
      action={
        <div className="flex items-center gap-2">
          <SegmentedControl
            options={METRIC_OPTIONS}
            value={metric}
            onChange={setMetric}
            ariaLabel="Measure"
            size="sm"
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowTable((v) => !v)}
            aria-pressed={showTable}
            aria-label={showTable ? 'Show chart' : 'Show as table'}
          >
            {showTable ? <LineChart className="h-4 w-4" /> : <Table2 className="h-4 w-4" />}
          </Button>
        </div>
      }
    >
      <dl className="mb-4 flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
        <div>
          <dt className="inline">Total </dt>
          <dd className="inline font-semibold text-foreground tabular-nums">
            {formatNumber(summary.total)}
          </dd>
        </div>
        <div>
          <dt className="inline">Daily average </dt>
          <dd className="inline font-semibold text-foreground tabular-nums">
            {formatNumber(summary.average)}
          </dd>
        </div>
        {summary.peak && summary.peak[metric] > 0 && (
          <div>
            <dt className="inline">Peak </dt>
            <dd className="inline font-semibold text-foreground tabular-nums">
              {formatNumber(summary.peak[metric])} on {formatDayLabel(summary.peak.date, 30)}
            </dd>
          </div>
        )}
      </dl>

      {showTable ? (
        <ActivityTable daily={daily} metric={metric} metricLabel={label} />
      ) : (
        <div
          className="h-64"
          role="img"
          aria-label={`${label} per day, total ${formatNumber(summary.total)}`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="activityFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={CHART_COLORS.series} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={CHART_COLORS.series} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="3 3" />
              <XAxis
                dataKey="label"
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
                minTickGap={16}
              />
              <YAxis
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
                width={44}
                allowDecimals={false}
                tickFormatter={(v: number) => formatCompactNumber(v)}
              />
              <Tooltip
                cursor={{ stroke: 'hsl(var(--muted-foreground))', strokeWidth: 1 }}
                content={<ChartTooltip seriesLabel={label} />}
              />
              <Area
                type="monotone"
                dataKey={metric}
                stroke={CHART_COLORS.series}
                strokeWidth={2}
                fill="url(#activityFill)"
                activeDot={{ r: 5, strokeWidth: 2, stroke: 'hsl(var(--card))' }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </SectionCard>
  )
}
