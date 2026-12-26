import React from 'react'
import { MessageSquare, Phone, Radio, Users } from 'lucide-react'
import { StatCard } from '@/components/common/StatCard'
import { formatCompactNumber, formatNumber } from '@/lib/formatters'
import { DashboardStats } from '@/types'
import { comparisonLabel, percentChange } from '../lib/metrics'

interface DashboardStatGridProps {
  stats: DashboardStats
}

/** Headline figures for the selected period, each compared with the period before it. */
export function DashboardStatGrid({ stats }: DashboardStatGridProps) {
  const { current, previous, totals, rangeDays } = stats
  const vs = comparisonLabel(rangeDays)

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
      <StatCard
        title="New users"
        value={formatNumber(current.newUsers)}
        trend={percentChange(current.newUsers, previous.newUsers)}
        trendLabel={vs}
        description={`${formatNumber(totals.users)} registered in total`}
        icon={Users}
      />
      <StatCard
        title="Messages sent"
        value={formatCompactNumber(current.messages)}
        trend={percentChange(current.messages, previous.messages)}
        trendLabel={vs}
        description={`${formatCompactNumber(totals.messages)} all time · ${formatNumber(totals.groups)} groups`}
        icon={MessageSquare}
      />
      <StatCard
        title="Calls"
        value={formatNumber(current.calls)}
        trend={percentChange(current.calls, previous.calls)}
        trendLabel={vs}
        description={`${formatCompactNumber(totals.calls)} all time`}
        icon={Phone}
      />
      <StatCard
        title="Online now"
        value={formatNumber(stats.onlineUsers)}
        description="Users with a live connection"
        icon={Radio}
        iconBg="bg-emerald-50 dark:bg-emerald-950/40"
        iconColor="text-emerald-600 dark:text-emerald-400"
        live
      />
    </div>
  )
}
