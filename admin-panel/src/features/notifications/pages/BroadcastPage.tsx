import React, { useState } from 'react'
import { CheckCircle2, AlertCircle, X } from 'lucide-react'
import { parseApiError } from '@/lib/api-client'
import { BroadcastFormValues } from '../schemas'
import { useSendBroadcast } from '../hooks/useNotifications'
import { BroadcastComposer } from '../components/BroadcastComposer'
import { MobilePushPreview } from '../components/MobilePushPreview'

export const BroadcastPage: React.FC = () => {
  const sendBroadcastMutation = useSendBroadcast()
  const [successBanner, setSuccessBanner] = useState<string | null>(null)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)
  const [previewValues, setPreviewValues] = useState({
    title: 'ChatApp Maintenance Update',
    body: 'We are rolling out improved voice call connection stability. Thank you for your patience!',
    highPriority: true,
    targetLabel: 'All Registered Users',
  })

  const handleSend = async (data: BroadcastFormValues) => {
    setErrorBanner(null)
    try {
      const result = await sendBroadcastMutation.mutateAsync(data)
      const count = result?.deliveredCount ?? 0
      setSuccessBanner(
        count > 0
          ? `Broadcast "${data.title}" successfully dispatched to ${count.toLocaleString()} active devices.`
          : `Broadcast "${data.title}" successfully queued and dispatched.`
      )
      setTimeout(() => setSuccessBanner(null), 6000)
    } catch (err) {
      setErrorBanner(parseApiError(err))
      setTimeout(() => setErrorBanner(null), 7000)
    }
  }

  const handleValuesChange = React.useCallback(
    (title: string, body: string, highPriority: boolean, targetLabel: string) => {
      setPreviewValues((prev) =>
        prev.title === title &&
        prev.body === body &&
        prev.highPriority === highPriority &&
        prev.targetLabel === targetLabel
          ? prev
          : { title, body, highPriority, targetLabel }
      )
    },
    []
  )

  return (
    <div className="space-y-6">
      {/* Compact Section Header */}
      <div className="flex flex-col gap-1.5 border-b border-[var(--card-border)] pb-4">
        <h1 className="text-[length:var(--text-page-title)] font-bold tracking-[-0.02em] leading-[1.2] text-[var(--color-text-primary)]">
          Broadcast Announcements
        </h1>
        <p className="text-[length:var(--text-page-subtitle)] font-normal leading-[1.5] text-[var(--color-text-secondary)]">
          Deliver push notifications, system announcements, maintenance alerts, and release updates to your users.
        </p>
      </div>

      {/* Toast / Status Banners */}
      {successBanner && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300 shadow-xs"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
            <p className="font-medium">{successBanner}</p>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
            className="text-emerald-600 hover:text-emerald-800 dark:text-emerald-400"
            aria-label="Dismiss success message"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {errorBanner && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800/60 dark:bg-red-950/40 dark:text-red-300 shadow-xs"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
            <p className="font-medium">{errorBanner}</p>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-red-600 hover:text-red-800 dark:text-red-400"
            aria-label="Dismiss error message"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Two-Column Compose & Preview Layout (~62% / ~38%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col">
          <BroadcastComposer
            isSending={sendBroadcastMutation.isPending}
            onSend={handleSend}
            onValuesChange={handleValuesChange}
          />
        </div>
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col">
          <MobilePushPreview
            title={previewValues.title}
            body={previewValues.body}
            highPriority={previewValues.highPriority}
            targetLabel={previewValues.targetLabel}
          />
        </div>
      </div>
    </div>
  )
}
