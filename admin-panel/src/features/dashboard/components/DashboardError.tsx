import React from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { parseApiError } from '@/lib/error-handler'

interface DashboardErrorProps {
  error: unknown
  onRetry: () => void
  /** True when older figures are still on screen: a slim banner instead of a full-page state. */
  stale?: boolean
}

export function DashboardError({ error, onRetry, stale = false }: DashboardErrorProps) {
  const message = parseApiError(error)

  if (stale) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300"
      >
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
        <span className="flex-1">
          Could not refresh: {message} The figures below are from the last successful update.
        </span>
        <Button type="button" size="sm" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      </div>
    )
  }

  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-4 py-16 text-center"
    >
      <AlertTriangle className="h-8 w-8 text-amber-500" aria-hidden />
      <p className="mt-3 text-base font-semibold text-foreground">
        Dashboard figures could not be loaded
      </p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{message}</p>
      <Button type="button" onClick={onRetry} className="mt-5 gap-1.5">
        <RefreshCw className="h-4 w-4" /> Try again
      </Button>
    </div>
  )
}
