import React from 'react'
import { Link } from 'react-router-dom'
import { Sliders, ArrowRight } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { AppConfig } from '@/types'
import { ROUTES } from '@/config/routes'

interface FeatureFlagsSummaryCardProps {
  config: AppConfig | undefined
}

const SUMMARY_FLAGS = [
  { key: 'voiceCalls', label: 'Voice Calling' },
  { key: 'videoCalls', label: 'Video Calling' },
  { key: 'groupChats', label: 'Group Chats' },
  { key: 'stories', label: 'Stories / Status' },
] as const

export const FeatureFlagsSummaryCard: React.FC<FeatureFlagsSummaryCardProps> = ({ config }) => {
  return (
    <Card className="h-full flex flex-col justify-between">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Sliders className="w-4 h-4 text-orange-500" /> Active Feature Flags
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              Subsystems currently enabled across mobile clients
            </CardDescription>
          </div>
          <Link to={ROUTES.APP_CONFIG}>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs text-orange-600 hover:text-orange-700 dark:text-orange-400"
            >
              Edit Flags <ArrowRight className="w-3 h-3 ml-1" />
            </Button>
          </Link>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        <div className="grid grid-cols-2 gap-3 text-xs">
          {SUMMARY_FLAGS.map(({ key, label }) => {
            const isEnabled = config?.features[key] ?? false
            return (
              <div
                key={key}
                className="p-3 rounded-xl border border-border bg-white dark:bg-stone-900/40 flex items-center justify-between"
              >
                <span className="font-medium text-stone-700 dark:text-stone-300">{label}</span>
                <Badge
                  variant={isEnabled ? 'success' : 'secondary'}
                  className="text-[10px] px-2 py-0.5"
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                      isEnabled ? 'bg-emerald-500' : 'bg-stone-400'
                    }`}
                  />
                  {isEnabled ? 'Enabled' : 'Disabled'}
                </Badge>
              </div>
            )
          })}
        </div>

        <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-900/40 border border-border flex items-center justify-between text-xs">
          <span className="text-stone-500 dark:text-stone-400">Attachment Limit:</span>
          <span className="font-semibold text-stone-900 dark:text-stone-100">
            {config?.features.mediaUploadLimitMb || 50} MB
          </span>
        </div>
      </CardContent>
    </Card>
  )
}
