import React, { useState } from 'react'
import { CheckCircle2, AlertCircle } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { parseApiError } from '@/lib/api-client'
import { BroadcastFormValues } from '../schemas'
import { useNotifications, useSendBroadcast } from '../hooks/useNotifications'
import { BroadcastComposer } from '../components/BroadcastComposer'
import { MobilePushPreview } from '../components/MobilePushPreview'
import { BroadcastHistoryTable } from '../components/BroadcastHistoryTable'

export const BroadcastPage: React.FC = () => {
  const { data: notifications = [] } = useNotifications()
  const sendBroadcastMutation = useSendBroadcast()
  const [successBanner, setSuccessBanner] = useState<string | null>(null)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)
  const [previewValues, setPreviewValues] = useState({
    title: 'ChatApp Maintenance Update',
    body: 'We are rolling out improved voice call connection stability. Thank you for your patience!',
  })

  const handleSend = async (data: BroadcastFormValues) => {
    setErrorBanner(null)
    try {
      const result = await sendBroadcastMutation.mutateAsync(data)
      const count = result?.deliveredCount ?? 0
      setSuccessBanner(
        count > 0
          ? `Broadcast "${data.title}" successfully dispatched to ${count} active devices!`
          : `Broadcast "${data.title}" successfully queued and dispatched!`
      )
      setTimeout(() => setSuccessBanner(null), 6000)
    } catch (err) {
      setErrorBanner(parseApiError(err))
      setTimeout(() => setErrorBanner(null), 7000)
    }
  }

  const handleValuesChange = React.useCallback((title: string, body: string) => {
    setPreviewValues((prev) =>
      prev.title === title && prev.body === body ? prev : { title, body }
    )
  }, [])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Broadcast Announcements"
        description="Deliver push announcements, system warnings, and release updates to millions of active users."
      />

      {successBanner && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300 animate-in fade-in">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <p className="font-medium">{successBanner}</p>
        </div>
      )}

      {errorBanner && (
        <div className="flex items-center gap-2.5 rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive animate-in fade-in">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <p className="font-medium">{errorBanner}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <BroadcastComposer
          isSending={sendBroadcastMutation.isPending}
          onSend={handleSend}
          onValuesChange={handleValuesChange}
        />
        <MobilePushPreview
          title={previewValues.title}
          body={previewValues.body}
        />
      </div>

      <BroadcastHistoryTable notifications={notifications} />
    </div>
  )
}
