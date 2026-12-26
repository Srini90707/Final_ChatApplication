import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { DEFAULT_RANGE_DAYS, parseRangeDays } from '../lib/metrics'

const AUTO_REFRESH_KEY = 'chatapp_admin_dashboard_auto_refresh'

/** The reporting range lives in the URL (?range=30), so a view can be bookmarked or shared. */
export function useDashboardRange() {
  const [params, setParams] = useSearchParams()
  const days = parseRangeDays(params.get('range'))

  const setDays = useCallback(
    (next: number) => {
      setParams(
        (prev) => {
          const updated = new URLSearchParams(prev)
          if (next === DEFAULT_RANGE_DAYS) updated.delete('range')
          else updated.set('range', String(next))
          return updated
        },
        { replace: true }
      )
    },
    [setParams]
  )

  return { days, setDays }
}

function readAutoRefresh(): boolean {
  try {
    return localStorage.getItem(AUTO_REFRESH_KEY) !== 'off'
  } catch {
    return true
  }
}

/** Per-browser preference; on by default. */
export function useAutoRefreshPreference() {
  const [enabled, setEnabled] = useState(readAutoRefresh)

  const toggle = useCallback(() => {
    setEnabled((prev) => {
      const next = !prev
      try {
        localStorage.setItem(AUTO_REFRESH_KEY, next ? 'on' : 'off')
      } catch {
        // Private mode: the choice lasts for this visit only
      }
      return next
    })
  }, [])

  return { enabled, toggle }
}
