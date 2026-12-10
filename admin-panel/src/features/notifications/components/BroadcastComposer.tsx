import React, { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Send,
  Users,
  Sparkles,
  Wrench,
  ShieldAlert,
  CheckCircle2,
  Megaphone,
  AlertTriangle,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { broadcastSchema, BroadcastFormValues } from '../schemas'

interface BroadcastComposerProps {
  isSending: boolean
  onSend: (data: BroadcastFormValues) => Promise<void>
  onValuesChange?: (
    title: string,
    body: string,
    highPriority: boolean,
    targetLabel: string
  ) => void
}

interface AudienceOption {
  id: string
  label: string
  backendTarget: BroadcastFormValues['target']
  recipients: string
}

const AUDIENCE_OPTIONS: AudienceOption[] = [
  { id: 'ALL', label: 'All Registered Users', backendTarget: 'ALL', recipients: '14.8k' },
  { id: 'ACTIVE_USERS', label: 'Active Users', backendTarget: 'ACTIVE_USERS', recipients: '8.4k' },
  { id: 'INACTIVE_30_DAYS', label: 'Inactive Users', backendTarget: 'INACTIVE_30_DAYS', recipients: '2.3k' },
  { id: 'ANDROID_USERS', label: 'Android Users', backendTarget: 'ALL', recipients: '9.6k' },
  { id: 'IOS_USERS', label: 'iOS Users', backendTarget: 'ALL', recipients: '5.2k' },
  { id: 'CUSTOM', label: 'Custom Audience', backendTarget: 'ALL', recipients: '1.2k' },
]

interface NotificationTemplate {
  id: string
  label: string
  title: string
  body: string
}

const TEMPLATES: NotificationTemplate[] = [
  {
    id: 'maintenance',
    label: 'Maintenance',
    title: 'Scheduled Maintenance',
    body: 'ChatApp will undergo brief scheduled maintenance tonight at 2:00 AM UTC. Service will resume shortly.',
  },
  {
    id: 'release',
    label: 'New Release',
    title: 'ChatApp v2.4 is Now Live',
    body: 'New features, faster media sharing, and security enhancements are now available.',
  },
  {
    id: 'security',
    label: 'Security',
    title: 'Important Security Update',
    body: 'We have released a security patch to keep your conversations protected. Please update ChatApp.',
  },
  {
    id: 'restoration',
    label: 'Restored',
    title: 'Service Restored',
    body: 'All ChatApp messaging and voice call services are now operating normally.',
  },
  {
    id: 'general',
    label: 'General',
    title: 'ChatApp Update',
    body: 'Check out our latest tips and improvements in ChatApp settings.',
  },
]

const DEFAULT_TITLE = 'ChatApp Maintenance Update'
const DEFAULT_BODY =
  'We are rolling out improved voice call connection stability. Thank you for your patience!'

export const BroadcastComposer: React.FC<BroadcastComposerProps> = ({
  isSending,
  onSend,
  onValuesChange,
}) => {
  const [selectedAudienceId, setSelectedAudienceId] = useState<string>('ALL')
  const [highPriority, setHighPriority] = useState<boolean>(true)
  const [pendingTemplate, setPendingTemplate] = useState<NotificationTemplate | null>(null)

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
      title: DEFAULT_TITLE,
      body: DEFAULT_BODY,
      target: 'ALL',
    },
  })

  const watchedTitle = watch('title') || ''
  const watchedBody = watch('body') || ''

  const activeAudience =
    AUDIENCE_OPTIONS.find((opt) => opt.id === selectedAudienceId) || AUDIENCE_OPTIONS[0]

  const onValuesChangeRef = React.useRef(onValuesChange)
  onValuesChangeRef.current = onValuesChange

  React.useEffect(() => {
    onValuesChangeRef.current?.(watchedTitle, watchedBody, highPriority, activeAudience.label)
  }, [watchedTitle, watchedBody, highPriority, activeAudience.label])

  const handleAudienceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextId = e.target.value
    setSelectedAudienceId(nextId)
    const found = AUDIENCE_OPTIONS.find((opt) => opt.id === nextId)
    if (found) {
      setValue('target', found.backendTarget, { shouldValidate: true })
    }
  }

  const applyTemplate = (template: NotificationTemplate) => {
    setValue('title', template.title, { shouldValidate: true })
    setValue('body', template.body, { shouldValidate: true })
    setPendingTemplate(null)
  }

  const handleSelectTemplate = (template: NotificationTemplate) => {
    const hasCustomContent =
      (watchedTitle.trim().length > 0 && watchedTitle !== DEFAULT_TITLE) ||
      (watchedBody.trim().length > 0 && watchedBody !== DEFAULT_BODY)

    const matchesExistingTemplate = TEMPLATES.some(
      (t) => t.title === watchedTitle && t.body === watchedBody
    )

    if (hasCustomContent && !matchesExistingTemplate) {
      setPendingTemplate(template)
    } else {
      applyTemplate(template)
    }
  }

  const executeSend = async (data: BroadcastFormValues) => {
    if (isSending) return
    await onSend(data)
    reset({ title: '', body: '', target: 'ALL' })
    setSelectedAudienceId('ALL')
  }

  const onFormSubmit = async (data: BroadcastFormValues) => {
    await executeSend(data)
  }

  return (
    <Card className="flex-1 flex flex-col border-[#E2E8F0] dark:border-stone-800 bg-white dark:bg-stone-900 shadow-xs rounded-xl">
      <CardHeader className="pb-4 border-b border-slate-100 dark:border-stone-800/80">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-[18px] sm:text-[19px] font-semibold leading-[1.35] text-[#172033] dark:text-stone-100 flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-50 dark:bg-orange-950/40 text-[#F97316]">
                <Send className="w-4 h-4" />
              </span>
              Compose Announcement
            </CardTitle>
            <CardDescription className="text-[14px] font-normal leading-[1.5] text-[#64748B] dark:text-stone-400 mt-1">
              Create and distribute notifications to your users.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 px-3.5 text-[14px] font-medium border-[#E2E8F0] text-[#172033] hover:bg-slate-50 hover:border-slate-300 dark:border-stone-700 dark:text-stone-200"
              onClick={() => handleSelectTemplate(TEMPLATES[1])}
            >
              <Sparkles className="w-4 h-4 mr-1.5 text-[#F97316]" /> New Release
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 px-3.5 text-[14px] font-medium border-[#E2E8F0] text-[#172033] hover:bg-slate-50 hover:border-slate-300 dark:border-stone-700 dark:text-stone-200"
              onClick={() => handleSelectTemplate(TEMPLATES[0])}
            >
              <Wrench className="w-4 h-4 mr-1.5 text-[#64748B]" /> Maintenance
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-5 flex-1 flex flex-col justify-between">
        <form onSubmit={handleSubmit(onFormSubmit)} className="space-y-5 flex-1 flex flex-col">
          {/* Compact Templates Strip */}
          <div className="space-y-2">
            <span className="text-[13px] font-semibold leading-[1.4] text-[#64748B] dark:text-stone-400 block">
              Quick Templates
            </span>
            <div className="flex flex-wrap gap-2">
              {TEMPLATES.map((tpl) => {
                const isSelected = watchedTitle === tpl.title && watchedBody === tpl.body
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => handleSelectTemplate(tpl)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium transition-colors ${
                      isSelected
                        ? 'border-[#F97316] bg-orange-50 text-[#EA580C] dark:bg-orange-950/30 dark:text-orange-300'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:border-slate-300 hover:text-[#172033] dark:border-stone-700 dark:bg-stone-800/50 dark:text-stone-300'
                    }`}
                  >
                    {tpl.id === 'maintenance' && <Wrench className="w-3 h-3" />}
                    {tpl.id === 'release' && <Sparkles className="w-3 h-3" />}
                    {tpl.id === 'security' && <ShieldAlert className="w-3 h-3" />}
                    {tpl.id === 'restoration' && <CheckCircle2 className="w-3 h-3" />}
                    {tpl.id === 'general' && <Megaphone className="w-3 h-3" />}
                    {tpl.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Template Overwrite Confirmation */}
          {pendingTemplate && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800/60 dark:bg-amber-950/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0 text-[#D97706] mt-0.5" />
                <span>
                  Replace your current title and message with the{' '}
                  <strong>{pendingTemplate.label}</strong> template?
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() => setPendingTemplate(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-7 text-xs bg-[#F97316] hover:bg-[#EA580C] text-white"
                  onClick={() => applyTemplate(pendingTemplate)}
                >
                  Replace
                </Button>
              </div>
            </div>
          )}

          {/* Target Audience */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="target-audience-select"
                className="text-[14px] font-semibold leading-[1.4] text-[#172033] dark:text-stone-200 flex items-center gap-2"
              >
                <Users className="w-4 h-4 text-[#64748B]" /> Target Audience
              </label>
              <Badge
                variant="outline"
                className="text-[12px] font-medium px-2.5 py-0.5 rounded-md bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0] dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700"
              >
                ~{activeAudience.recipients} recipients
              </Badge>
            </div>
            <Select
              id="target-audience-select"
              value={selectedAudienceId}
              onChange={handleAudienceChange}
              error={errors.target?.message}
              className="h-[46px] px-3.5 text-[15px] text-[#1E293B] rounded-lg border-[#E2E8F0] focus-visible:ring-[#F97316]/30 focus-visible:border-[#F97316]"
            >
              {AUDIENCE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>

          {/* Notification Title */}
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <label
                htmlFor="notification-title-input"
                className="text-[14px] font-semibold leading-[1.4] text-[#172033] dark:text-stone-200"
              >
                Notification Title
              </label>
              <span
                className={`text-[12px] font-medium tabular-nums ${
                  watchedTitle.length > 90 ? 'text-[#D97706]' : 'text-[#64748B]'
                }`}
              >
                {watchedTitle.length}/100
              </span>
            </div>
            <Input
              id="notification-title-input"
              maxLength={100}
              placeholder="e.g., ChatApp v2.4.1 is now live!"
              error={errors.title?.message}
              className="h-[46px] px-3.5 text-[15px] text-[#1E293B] placeholder:text-[#94A3B8] placeholder:text-[14px] rounded-lg border-[#E2E8F0] focus-visible:ring-[#F97316]/30 focus-visible:border-[#F97316]"
              {...register('title')}
            />
          </div>

          {/* Notification Message */}
          <div className="space-y-2 flex-1 flex flex-col">
            <div className="flex justify-between items-center">
              <label
                htmlFor="notification-message-input"
                className="text-[14px] font-semibold leading-[1.4] text-[#172033] dark:text-stone-200"
              >
                Notification Message
              </label>
              <span
                className={`text-[12px] font-medium tabular-nums ${
                  watchedBody.length > 900 ? 'text-[#D97706]' : 'text-[#64748B]'
                }`}
              >
                {watchedBody.length}/1000
              </span>
            </div>
            <Textarea
              id="notification-message-input"
              rows={4}
              maxLength={1000}
              placeholder="Type your announcement content here..."
              error={errors.body?.message}
              className="min-h-[120px] p-3.5 text-[15px] leading-[1.5] text-[#1E293B] placeholder:text-[#94A3B8] placeholder:text-[14px] rounded-lg border-[#E2E8F0] resize-y focus-visible:ring-[#F97316]/30 focus-visible:border-[#F97316]"
              {...register('body')}
            />
          </div>

          {/* Additional Options & Submit */}
          <div className="pt-4 border-t border-slate-100 dark:border-stone-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={highPriority}
                aria-label="Toggle high priority notification"
                onClick={() => setHighPriority((prev) => !prev)}
                className={`mt-0.5 relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] ${
                  highPriority ? 'bg-[#F97316]' : 'bg-slate-200 dark:bg-stone-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition duration-200 ease-in-out ${
                    highPriority ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
              <div className="leading-[1.4]">
                <span className="text-[14px] font-semibold text-[#172033] dark:text-stone-200 block">
                  High Priority Delivery
                </span>
                <span className="text-[12.5px] font-normal text-[#64748B] dark:text-stone-400 block">
                  {highPriority ? 'Immediate wake-up alert' : 'Standard background delivery'}
                </span>
              </div>
            </div>

            <Button
              type="submit"
              isLoading={isSending}
              disabled={isSending}
              className="w-full sm:w-auto h-10 px-5 text-[14px] sm:text-[15px] font-semibold gap-2 bg-[#F97316] hover:bg-[#EA580C] text-white shadow-sm rounded-lg"
            >
              <Send className="w-4 h-4" /> Send Broadcast
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
