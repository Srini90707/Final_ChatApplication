import React from 'react'
import { Activity, AlertTriangle } from 'lucide-react'
import { SectionCard } from '@/components/common/SectionCard'
import { SystemHealth } from '@/types'
import { formatUptime, percentOf } from '../lib/metrics'
import { HealthStatusBadge } from './HealthStatusBadge'
import { HealthMeter, HealthTile } from './HealthParts'

interface HealthCardProps {
  health: SystemHealth
  roundTripMs: number
}

/** Live server health. Every value is measured on the server or in this browser. */
export function HealthCard({ health, roundTripMs }: HealthCardProps) {
  const { database, pool, jvm } = health
  const heapPercent = percentOf(jvm.heapUsedMb, jvm.heapMaxMb)
  const poolPercent = percentOf(pool.active, pool.max)
  const dbName =
    [database.product, database.version?.split(' ')[0]].filter(Boolean).join(' ') || 'Database'

  return (
    <SectionCard
      title="System health"
      description="Checked on every refresh"
      icon={Activity}
      className="h-full"
      action={<HealthStatusBadge status={health.status} />}
    >
      {health.issues.length > 0 && (
        <ul
          className="mb-4 space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300"
          role="alert"
        >
          {health.issues.map((issue) => (
            <li key={issue} className="flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {issue}
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-3">
        <HealthTile
          label="API round trip"
          value={`${roundTripMs} ms`}
          hint="Measured from this browser"
        />
        <HealthTile
          label={dbName}
          value={database.latencyMs === null ? 'Unreachable' : `${database.latencyMs} ms`}
          hint="Query round trip"
          status={database.status}
        />
        <HealthTile
          label="Uptime"
          value={formatUptime(jvm.uptimeSeconds)}
          hint={`Java ${jvm.javaVersion}`}
        />
        <HealthTile
          label="CPU"
          value={jvm.cpuPercent === null ? 'n/a' : `${jvm.cpuPercent}%`}
          hint={`${jvm.processors} cores available`}
        />
      </div>

      <div className="mt-4 space-y-3.5">
        <HealthMeter
          label="Memory (heap)"
          percent={heapPercent}
          detail={`${jvm.heapUsedMb} / ${jvm.heapMaxMb} MB`}
        />
        <HealthMeter
          label="Database connections"
          percent={poolPercent}
          detail={
            pool.max === null
              ? 'Not reported'
              : `${pool.active ?? 0} busy of ${pool.max}${pool.waiting ? ` · ${pool.waiting} waiting` : ''}`
          }
        />
      </div>
    </SectionCard>
  )
}
