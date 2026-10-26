import React from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Send, Users, Sparkles, Info } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { broadcastSchema, BroadcastFormValues } from '../schemas'

interface BroadcastComposerProps {
  isSending: boolean
  onSend: (data: BroadcastFormValues) => Promise<void>
  onValuesChange?: (title: string, body: string) => void
}

export const BroadcastComposer: React.FC<BroadcastComposerProps> = ({
  isSending,
  onSend,
  onValuesChange,
}) => {
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<BroadcastFormValues>({
    resolver: zodResolver(broadcastSchema),
    defaultValues: {
      title: 'ChatApp Maintenance Update',
      body: 'We are rolling out improved voice call connection stability. Thank you for your patience!',
      target: 'ALL',
    },
  })

  const watchedTitle = watch('title')
  const watchedBody = watch('body')

  const onValuesChangeRef = React.useRef(onValuesChange)
  onValuesChangeRef.current = onValuesChange

  React.useEffect(() => {
    onValuesChangeRef.current?.(watchedTitle || '', watchedBody || '')
  }, [watchedTitle, watchedBody])

  const onSubmit = async (data: BroadcastFormValues) => {
    await onSend(data)
    reset({ title: '', body: '', target: 'ALL' })
  }

  const fillTemplate = (title: string, body: string) => {
    setValue('title', title, { shouldValidate: true })
    setValue('body', body, { shouldValidate: true })
  }

  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Send className="w-4 h-4 text-orange-500" /> Compose Announcement
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              Notification will be sent via Firebase Cloud Messaging & Apple APNs
            </CardDescription>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-xs">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs border-orange-200 hover:border-orange-300 hover:text-orange-600"
              onClick={() =>
                fillTemplate(
                  'App Update Available 🚀',
                  'New features and security patches are now live. Update in the App Store/Play Store.'
                )
              }
            >
              <Sparkles className="w-3.5 h-3.5 mr-1 text-orange-500" /> New Release
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs border-orange-200 hover:border-orange-300 hover:text-orange-600"
              onClick={() =>
                fillTemplate(
                  'Scheduled Maintenance ⚠️',
                  'ChatApp will be briefly unavailable tonight at 2:00 AM UTC for database upgrades.'
                )
              }
            >
              Maintenance
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-stone-900 dark:text-stone-200 uppercase tracking-wider flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-orange-500" /> Target Audience Segment
            </label>
            <Select {...register('target')} error={errors.target?.message}>
              <option value="ALL">All Registered Users (14.8k recipients)</option>
              <option value="ACTIVE_USERS">Active Users in Last 7 Days (8.4k recipients)</option>
              <option value="INACTIVE_30_DAYS">Inactive Users &gt; 30 Days (2.3k recipients)</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label className="text-xs font-semibold text-stone-900 dark:text-stone-200 uppercase tracking-wider">
                Notification Title
              </label>
              <span className="text-[11px] text-stone-400">{watchedTitle?.length || 0}/100</span>
            </div>
            <Input
              placeholder="e.g., ChatApp v2.4.1 is now live!"
              error={errors.title?.message}
              {...register('title')}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between items-center">
              <label className="text-xs font-semibold text-stone-900 dark:text-stone-200 uppercase tracking-wider">
                Notification Message
              </label>
              <span className="text-[11px] text-stone-400">{watchedBody?.length || 0}/1000</span>
            </div>
            <Textarea
              rows={4}
              placeholder="Type your announcement content here..."
              error={errors.body?.message}
              {...register('body')}
            />
          </div>

          <div className="pt-2 flex items-center justify-between">
            <span className="text-xs text-stone-500 flex items-center gap-1">
              <Info className="w-3.5 h-3.5 text-stone-400" /> High priority delivery push flag enabled
            </span>
            <Button type="submit" isLoading={isSending} className="gap-2 shadow-orange-btn">
              <Send className="w-4 h-4" /> Send Broadcast Now
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
