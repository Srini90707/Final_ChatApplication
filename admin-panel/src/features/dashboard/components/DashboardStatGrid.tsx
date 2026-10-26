import React from 'react'
import { Bell, Activity, Sliders, ShieldCheck } from 'lucide-react'
import { StatCard } from '@/components/common/StatCard'
import { AppConfig, DashboardStats } from '@/types'

interface DashboardStatGridProps {
  stats: DashboardStats
  config: AppConfig | undefined
  broadcastCount: number
}

export const DashboardStatGrid: React.FC<DashboardStatGridProps> = ({
  stats,
  config,
  broadcastCount,
}) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
      <StatCard
        title="Broadcasts Dispatched"
        value={broadcastCount}
        trend={25}
        trendLabel="vs last month"
        icon={Bell}
        iconBg="bg-orange-50 dark:bg-orange-950/60"
        iconColor="text-orange-500"
      />
      <StatCard
        title="API Latency"
        value={`${stats.systemHealth.apiLatencyMs}ms`}
        trend={-12.4}
        trendInverted={true}
        trendLabel="faster response"
        icon={Activity}
        iconBg="bg-orange-50 dark:bg-orange-950/60"
        iconColor="text-orange-500"
      />
      <StatCard
        title="Supported Min Version"
        value={`v${config?.minSupportedAppVersion || '2.3.0'}`}
        description={config?.forceUpdate ? 'Force update enabled' : 'Flexible upgrade policy'}
        icon={Sliders}
        iconBg="bg-orange-50 dark:bg-orange-950/60"
        iconColor="text-orange-500"
      />
      <StatCard
        title="System State"
        value={config?.maintenanceMode ? 'Maintenance' : 'Live & Serving'}
        description={config?.maintenanceMode ? 'Downtime active' : 'All client clusters active'}
        icon={ShieldCheck}
        iconBg="bg-orange-50 dark:bg-orange-950/60"
        iconColor="text-orange-500"
      />
    </div>
  )
}
