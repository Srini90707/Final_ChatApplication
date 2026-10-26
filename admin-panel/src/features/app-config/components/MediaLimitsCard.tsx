import React from 'react'
import { HardDrive, Users } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { FormField } from '@/components/common/FormField'

interface MediaLimitsCardProps {
  mediaUploadLimitMb: number
  maxGroupMembers: number
  onMediaLimitChange: (val: number) => void
  onGroupLimitChange: (val: number) => void
}

export const MediaLimitsCard: React.FC<MediaLimitsCardProps> = ({
  mediaUploadLimitMb,
  maxGroupMembers,
  onMediaLimitChange,
  onGroupLimitChange,
}) => {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-3.5 rounded-xl border border-border bg-white dark:bg-stone-900/40">
            <FormField
              label="Max Media Upload Limit (MB)"
              hint="Ceiling limit per file attachment sent in conversation"
            >
              <div className="relative">
                <HardDrive className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-orange-500" />
                <Input
                  type="number"
                  value={mediaUploadLimitMb}
                  onChange={(e) => onMediaLimitChange(Number(e.target.value))}
                  className="pl-10"
                />
              </div>
            </FormField>
          </div>

          <div className="p-3.5 rounded-xl border border-border bg-white dark:bg-stone-900/40">
            <FormField
              label="Max Group Members Limit"
              hint="Maximum participant count allowed per group conversation"
            >
              <div className="relative">
                <Users className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-orange-500" />
                <Input
                  type="number"
                  value={maxGroupMembers}
                  onChange={(e) => onGroupLimitChange(Number(e.target.value))}
                  className="pl-10"
                />
              </div>
            </FormField>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
