import React from 'react'
import { PhoneCall } from 'lucide-react'
import { SectionCard } from '@/components/common/SectionCard'
import { CHART_COLORS } from '@/config/constants'
import { formatNumber } from '@/lib/formatters'
import { callOutcomeLabel } from '../lib/metrics'

interface CallOutcomesCardProps {
  outcomes: { status: string; count: number }[]
}

/** Horizontal bars, largest first, each labeled with its count and share (no legend needed). */
export function CallOutcomesCard({ outcomes }: CallOutcomesCardProps) {
  const total = outcomes.reduce((acc, o) => acc + o.count, 0)
  const max = outcomes.reduce((acc, o) => Math.max(acc, o.count), 0)

  return (
    <SectionCard
      title="Call outcomes"
      description="How calls in this period ended"
      icon={PhoneCall}
      className="h-full"
    >
      {total === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No calls in this period.</p>
      ) : (
        <ul className="space-y-3" aria-label="Call outcomes">
          {outcomes.map((o) => {
            const share = Math.round((o.count / total) * 100)
            return (
              <li key={o.status} className="group">
                <div className="mb-1 flex items-baseline justify-between text-xs">
                  <span className="font-medium text-foreground">{callOutcomeLabel(o.status)}</span>
                  <span className="tabular-nums text-muted-foreground">
                    <span className="font-semibold text-foreground">{formatNumber(o.count)}</span> ·{' '}
                    {share}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-muted">
                  <div
                    className="h-full rounded-full transition-[width,filter] duration-500 group-hover:brightness-110"
                    style={{
                      width: `${max ? Math.max(2, (o.count / max) * 100) : 0}%`,
                      backgroundColor: CHART_COLORS.series,
                    }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </SectionCard>
  )
}
