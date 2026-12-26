import React from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useNow } from '@/hooks/useNow'
import { cn } from '@/lib/utils'
import { RangeSelector } from './RangeSelector'

interface DashboardToolbarProps {
  days: number
  onDaysChange: (days: number) => void
  updatedAt: number
  isFetching: boolean
  autoRefresh: boolean
  onToggleAutoRefresh: () => void
  onRefresh: () => void
}

function updatedLabel(updatedAt: number, now: number): string {
  if (!updatedAt) return 'Not loaded yet'
  const seconds = Math.max(0, Math.round((now - updatedAt) / 1000))
  if (seconds < 5) return 'Updated just now'
  if (seconds < 60) return `Updated ${seconds}s ago`
  return `Updated ${Math.floor(seconds / 60)}m ago`
}

/** One row above everything it scopes: the range applies to every figure on the page. */
export function DashboardToolbar({
  days,
  onDaysChange,
  updatedAt,
  isFetching,
  autoRefresh,
  onToggleAutoRefresh,
  onRefresh,
}: DashboardToolbarProps) {
  const now = useNow(1000)

  return (
    <div className="flex flex-wrap items-center gap-3">
      <RangeSelector value={days} onChange={onDaysChange} />

      <div className="ml-auto flex flex-wrap items-center gap-3">
        <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
          {isFetching ? 'Refreshing…' : updatedLabel(updatedAt, now)}
        </span>

        <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer">
          <Switch
            checked={autoRefresh}
            onCheckedChange={onToggleAutoRefresh}
            id="dashboard-auto-refresh"
          />
          <span>Auto-refresh</span>
        </label>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={isFetching}
          aria-label="Refresh dashboard"
          className="gap-1.5"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
          Refresh
        </Button>
      </div>
    </div>
  )
}
