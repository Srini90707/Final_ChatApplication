import React from 'react'
import { Sliders, PhoneCall, Video, Users, Camera } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { AppConfig } from '@/types'

interface FeatureFlagsCardProps {
  features: AppConfig['features']
  onToggleFeature: <K extends keyof AppConfig['features']>(
    key: K,
    val: AppConfig['features'][K]
  ) => void
}

interface FlagConfig {
  key: 'voiceCalls' | 'videoCalls' | 'groupChats' | 'stories'
  title: string
  subtitle: string
  icon: React.ComponentType<{ className?: string }>
}

const FEATURE_DEFINITIONS: FlagConfig[] = [
  {
    key: 'voiceCalls',
    title: 'Voice Calling',
    subtitle: 'WebRTC low-latency audio calls',
    icon: PhoneCall,
  },
  {
    key: 'videoCalls',
    title: 'Video Calling',
    subtitle: 'HD 1-on-1 and group video feeds',
    icon: Video,
  },
  {
    key: 'groupChats',
    title: 'Group Chats',
    subtitle: 'Community rooms and multi-user groups',
    icon: Users,
  },
  {
    key: 'stories',
    title: 'Status & Stories',
    subtitle: '24-hour ephemeral photo/video updates',
    icon: Camera,
  },
]

export const FeatureFlagsCard: React.FC<FeatureFlagsCardProps> = ({
  features,
  onToggleFeature,
}) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Sliders className="w-4 h-4 text-orange-500" /> Global Feature Flags
        </CardTitle>
        <CardDescription className="text-xs">
          Toggle specific real-time subsystem capabilities across iOS, Android, and Web
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {FEATURE_DEFINITIONS.map(({ key, title, subtitle, icon: Icon }) => (
            <div
              key={key}
              className="flex items-center justify-between p-3.5 rounded-xl border border-border bg-white dark:bg-stone-900/40"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-orange-50 dark:bg-orange-950/60 text-orange-500">
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 block">
                    {title}
                  </span>
                  <span className="text-xs text-stone-500">{subtitle}</span>
                </div>
              </div>
              <Switch
                checked={features[key]}
                onCheckedChange={(checked) => onToggleFeature(key, checked)}
              />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
