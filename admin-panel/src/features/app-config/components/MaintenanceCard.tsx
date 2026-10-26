import React from 'react'
import { AlertTriangle } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'

interface MaintenanceCardProps {
  maintenanceMode: boolean
  maintenanceMessage: string
  onModeChange: (enabled: boolean) => void
  onMessageChange: (message: string) => void
}

export const MaintenanceCard: React.FC<MaintenanceCardProps> = ({
  maintenanceMode,
  maintenanceMessage,
  onModeChange,
  onMessageChange,
}) => {
  return (
    <Card
      className={`border-2 transition-colors ${
        maintenanceMode ? 'border-amber-500 bg-amber-500/5' : 'border-border'
      }`}
    >
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <AlertTriangle
                className={`w-4 h-4 ${
                  maintenanceMode ? 'text-amber-500' : 'text-stone-400'
                }`}
              />
              Maintenance Mode
            </CardTitle>
            <CardDescription className="text-xs mt-0.5">
              When active, non-admin mobile clients receive a maintenance downtime screen
            </CardDescription>
          </div>
          <Switch checked={maintenanceMode} onCheckedChange={onModeChange} />
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-stone-900 dark:text-stone-200 uppercase tracking-wider">
            Maintenance Notice Message
          </label>
          <Textarea
            rows={2}
            value={maintenanceMessage}
            onChange={(e) => onMessageChange(e.target.value)}
            placeholder="Message shown to users during downtime..."
          />
        </div>
      </CardContent>
    </Card>
  )
}
