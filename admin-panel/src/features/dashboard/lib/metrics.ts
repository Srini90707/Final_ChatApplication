/** A per-day measure the activity chart can show. */
export type ActivityMetric = 'messages' | 'newUsers' | 'calls'

export const RANGE_OPTIONS = [
  { days: 1, label: 'Today' },
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
] as const

export const DEFAULT_RANGE_DAYS = 7

/** Range from the URL (?range=30). Anything else falls back to the default. */
export function parseRangeDays(value: string | null): number {
  const days = Number(value)
  return RANGE_OPTIONS.some((o) => o.days === days) ? days : DEFAULT_RANGE_DAYS
}

/** "previous 7 days", "yesterday" — what a trend is compared with. */
export function comparisonLabel(days: number): string {
  return days === 1 ? 'vs yesterday' : `vs previous ${days} days`
}

/**
 * Change from the previous period in percent, one decimal. Null when there is nothing to compare
 * with (previous period empty but this one not), which the UI shows as "New" rather than ∞%.
 */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return Math.round(((current - previous) / previous) * 1000) / 10
}

export function formatUptime(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86_400)
  const hours = Math.floor((totalSeconds % 86_400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

/** Share in percent (0–100), or null when the maximum is unknown. */
export function percentOf(value: number | null, max: number | null): number | null {
  if (value === null || max === null || max <= 0) return null
  return Math.min(100, Math.round((value / max) * 100))
}

/** "Mon 12" for short ranges, "Mar 12" for long ones. Dates are server days (YYYY-MM-DD). */
export function formatDayLabel(isoDate: string, rangeDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return new Intl.DateTimeFormat(
    'en-US',
    rangeDays <= 7 ? { weekday: 'short', day: 'numeric' } : { month: 'short', day: 'numeric' }
  ).format(date)
}

/** Call statuses as people say them. */
export function callOutcomeLabel(status: string): string {
  const labels: Record<string, string> = {
    ENDED: 'Completed',
    MISSED: 'Missed',
    DECLINED: 'Declined',
    CANCELLED: 'Cancelled',
    BUSY: 'Busy',
    ACCEPTED: 'In progress',
    RINGING: 'Ringing',
  }
  return labels[status] ?? status.charAt(0) + status.slice(1).toLowerCase()
}
