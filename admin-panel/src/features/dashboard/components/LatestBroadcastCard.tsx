import React from 'react'
import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { BroadcastNotification } from '@/types'
import { ROUTES } from '@/config/routes'
import { formatDateTime, formatNumber } from '@/lib/formatters'
import { sanitizeSnippet } from '@/lib/sanitize'

interface LatestBroadcastCardProps {
  broadcast: BroadcastNotification | undefined
}

export const LatestBroadcastCard: React.FC<LatestBroadcastCardProps> = ({ broadcast }) => {
  return (
    <Card className="h-full flex flex-col justify-between">
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <div>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Bell className="w-4 h-4 text-orange-500" /> Latest Broadcast
          </CardTitle>
          <CardDescription className="text-xs">Most recent push notification dispatched</CardDescription>
        </div>
        <Link
          to={ROUTES.NOTIFICATIONS}
          className="text-xs font-semibold text-orange-600 hover:text-orange-700 hover:underline"
        >
          View History
        </Link>
      </CardHeader>
      <CardContent>
        {broadcast ? (
          <div className="p-4 rounded-xl border border-border bg-stone-50/50 dark:bg-stone-900/30 space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                {sanitizeSnippet(broadcast.title, 50)}
              </h4>
              <Badge variant="outline" className="text-[10px]">
                {broadcast.target}
              </Badge>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
              {sanitizeSnippet(broadcast.body, 120)}
            </p>
            <div className="pt-2 border-t border-border flex justify-between items-center text-[11px] text-stone-500">
              <span>
                Delivered:{' '}
                <strong className="text-stone-900 dark:text-stone-100">
                  {formatNumber(broadcast.deliveredCount)}
                </strong>
              </span>
              <span>{formatDateTime(broadcast.sentAt)}</span>
            </div>
          </div>
        ) : (
          <p className="text-xs text-stone-400 italic">No broadcast notifications sent yet.</p>
        )}
      </CardContent>
    </Card>
  )
}
