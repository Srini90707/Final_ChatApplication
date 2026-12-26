import React from 'react'
import { AlertTriangle, PlugZap, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { isEndpointUnavailable, parseApiError } from '@/lib/error-handler'

interface ServerFeatureStateProps {
  /** What the page manages, e.g. "App configuration" */
  feature: string
  error: unknown
  onRetry?: () => void
}

/**
 * Shown when a page's data cannot be loaded. Distinguishes "this server has no such endpoint"
 * (nothing to retry, and no demo data pretending otherwise) from a real failure.
 */
export function ServerFeatureState({ feature, error, onRetry }: ServerFeatureStateProps) {
  const unavailable = isEndpointUnavailable(error)
  const Icon = unavailable ? PlugZap : AlertTriangle

  return (
    <div
      role={unavailable ? 'status' : 'alert'}
      className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-16 text-center"
    >
      <div className="rounded-2xl border border-orange-100 bg-orange-50 p-3 text-orange-500 dark:border-orange-900/40 dark:bg-orange-950/60">
        <Icon className="h-6 w-6" aria-hidden />
      </div>
      <p className="mt-4 text-base font-semibold text-foreground">
        {unavailable
          ? `${feature} is not available on this server`
          : `${feature} could not be loaded`}
      </p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">
        {unavailable
          ? 'The connected backend does not provide this feature yet. Nothing shown here would be real, so the page stays empty until the server supports it.'
          : parseApiError(error)}
      </p>
      {!unavailable && onRetry && (
        <Button type="button" variant="outline" onClick={onRetry} className="mt-5 gap-1.5">
          <RefreshCw className="h-4 w-4" /> Try again
        </Button>
      )}
    </div>
  )
}
