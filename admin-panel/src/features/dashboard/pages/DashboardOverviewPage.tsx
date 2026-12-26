import React from 'react'
import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { ROUTES } from '@/config/routes'
import { cn } from '@/lib/utils'
import { useAppConfig } from '@/features/app-config/hooks/useAppConfig'
import { useNotifications } from '@/features/notifications/hooks/useNotifications'
import { ActivityChart } from '../components/ActivityChart'
import { CallOutcomesCard } from '../components/CallOutcomesCard'
import { DashboardError } from '../components/DashboardError'
import { DashboardSkeleton } from '../components/DashboardSkeleton'
import { DashboardStatGrid } from '../components/DashboardStatGrid'
import { DashboardToolbar } from '../components/DashboardToolbar'
import { FeatureFlagsSummaryCard } from '../components/FeatureFlagsSummaryCard'
import { HealthCard } from '../components/HealthCard'
import { LatestBroadcastCard } from '../components/LatestBroadcastCard'
import { useAutoRefreshPreference, useDashboardRange } from '../hooks/useDashboardControls'
import { useDashboardStats } from '../hooks/useDashboardStats'

export const DashboardOverviewPage: React.FC = () => {
  const { days, setDays } = useDashboardRange()
  const autoRefresh = useAutoRefreshPreference()
  const stats = useDashboardStats(days, autoRefresh.enabled)
  const { data: notifications = [] } = useNotifications()
  // Only shown where the server provides app configuration.
  const { data: config } = useAppConfig()

  const snapshot = stats.data
  const refetch = () => void stats.refetch()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Live usage and health of the chat service."
        actions={
          <Link to={ROUTES.NOTIFICATIONS}>
            <Button size="sm" className="gap-1.5 shadow-orange-btn">
              <Bell className="w-3.5 h-3.5" /> New broadcast
            </Button>
          </Link>
        }
      />

      <DashboardToolbar
        days={days}
        onDaysChange={setDays}
        updatedAt={stats.dataUpdatedAt}
        isFetching={stats.isFetching}
        autoRefresh={autoRefresh.enabled}
        onToggleAutoRefresh={autoRefresh.toggle}
        onRefresh={refetch}
      />

      {!snapshot && stats.isPending && <DashboardSkeleton />}
      {!snapshot && stats.isError && <DashboardError error={stats.error} onRetry={refetch} />}

      {snapshot && (
        <div
          className={cn(
            'space-y-6 transition-opacity duration-200',
            stats.isPlaceholderData && 'opacity-60'
          )}
          aria-busy={stats.isPlaceholderData}
        >
          {stats.isError && <DashboardError error={stats.error} onRetry={refetch} stale />}

          <DashboardStatGrid stats={snapshot.stats} />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            <div className="lg:col-span-2">
              <ActivityChart daily={snapshot.stats.daily} rangeDays={snapshot.stats.rangeDays} />
            </div>
            <CallOutcomesCard outcomes={snapshot.stats.callOutcomes} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
            <HealthCard health={snapshot.stats.health} roundTripMs={snapshot.roundTripMs} />
            <div className="grid gap-6">
              <LatestBroadcastCard broadcast={notifications[0]} />
              {config && <FeatureFlagsSummaryCard config={config} />}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
