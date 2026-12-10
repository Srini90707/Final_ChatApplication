import React from 'react'
import { Link } from 'react-router-dom'
import { Bell, Sliders } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Loader } from '@/components/common/Loader'
import { HealthCard } from '../components/HealthCard'
import { DashboardStatGrid } from '../components/DashboardStatGrid'
import { FeatureFlagsSummaryCard } from '../components/FeatureFlagsSummaryCard'
import { LatestBroadcastCard } from '../components/LatestBroadcastCard'
import { AuditBannerCard } from '../components/AuditBannerCard'
import { useDashboardStats } from '../hooks/useDashboardStats'
import { useAppConfig } from '@/features/app-config/hooks/useAppConfig'
import { useNotifications } from '@/features/notifications/hooks/useNotifications'
import { ROUTES } from '@/config/routes'

export const DashboardOverviewPage: React.FC = () => {
  const {
    data: stats,
    isLoading: statsLoading,
    isError: statsError,
    refetch: refetchStats,
  } = useDashboardStats(7)
  const { data: config, isLoading: configLoading } = useAppConfig()
  const { data: notifications = [], isLoading: notifsLoading } = useNotifications()

  if (statsLoading || configLoading || notifsLoading) {
    return <Loader text="Loading system console overview..." />
  }

  if (statsError || !stats) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
        <p className="text-base font-semibold text-[#172033] dark:text-stone-100">
          Unable to load dashboard overview
        </p>
        <p className="text-sm text-[#64748B] dark:text-stone-400 mt-1 max-w-md">
          The server returned an error or your session may have expired. Please try again or sign in again.
        </p>
        <Button
          type="button"
          onClick={() => refetchStats()}
          className="mt-4 bg-[#F97316] hover:bg-[#EA580C] text-white"
        >
          Retry
        </Button>
      </div>
    )
  }

  const latestBroadcast = notifications[0]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Overview"
        description="Monitor system health, broadcast announcements, feature flags, and administrative operations."
        actions={
          <div className="flex items-center gap-2">
            <Link to={ROUTES.APP_CONFIG}>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 border-orange-200 hover:border-orange-300 hover:text-orange-600 dark:border-stone-700 dark:hover:text-orange-400 bg-white dark:bg-card"
              >
                <Sliders className="w-3.5 h-3.5" />
                Configure Features
              </Button>
            </Link>
            <Link to={ROUTES.NOTIFICATIONS}>
              <Button size="sm" className="gap-1.5 shadow-orange-btn">
                <Bell className="w-3.5 h-3.5" />
                New Broadcast
              </Button>
            </Link>
          </div>
        }
      />

      <DashboardStatGrid
        stats={stats}
        config={config}
        broadcastCount={notifications.length}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <HealthCard health={stats.systemHealth} />
        <FeatureFlagsSummaryCard config={config} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <LatestBroadcastCard broadcast={latestBroadcast} />
        <AuditBannerCard />
      </div>
    </div>
  )
}
