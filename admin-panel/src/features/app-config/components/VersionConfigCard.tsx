import React from 'react'
import { RefreshCw } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'

interface VersionConfigCardProps {
  minVersion: string
  forceUpdate: boolean
  onMinVersionChange: (ver: string) => void
  onForceUpdateChange: (force: boolean) => void
}

export const VersionConfigCard: React.FC<VersionConfigCardProps> = ({
  minVersion,
  forceUpdate,
  onMinVersionChange,
  onForceUpdateChange,
}) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <RefreshCw className="w-4 h-4 text-orange-500" /> Client Versioning & Force-Update
        </CardTitle>
        <CardDescription className="text-xs">
          Govern the minimum acceptable client version required to authenticate
        </CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-stone-900 dark:text-stone-200 uppercase tracking-wider">
            Minimum Supported Version (SemVer)
          </label>
          <Input
            value={minVersion}
            onChange={(e) => onMinVersionChange(e.target.value)}
            placeholder="e.g. 2.3.0"
          />
          <p className="text-[11px] text-stone-500">
            Clients below this version will be prompted to update before continuing.
          </p>
        </div>

        <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-stone-50/50 dark:bg-stone-900/30">
          <div>
            <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 block">
              Force Immediate Update
            </span>
            <span className="text-xs text-stone-500 block mt-0.5">
              Block app launch until the user installs latest version
            </span>
          </div>
          <Switch checked={forceUpdate} onCheckedChange={onForceUpdateChange} />
        </div>
      </CardContent>
    </Card>
  )
}
