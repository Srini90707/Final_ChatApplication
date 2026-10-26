import React from 'react'
import { Clock } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { BroadcastNotification } from '@/types'
import { formatDateTime, formatNumber } from '@/lib/formatters'
import { sanitizeSnippet } from '@/lib/sanitize'

interface BroadcastHistoryTableProps {
  notifications: BroadcastNotification[]
}

export const BroadcastHistoryTable: React.FC<BroadcastHistoryTableProps> = ({
  notifications,
}) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Clock className="w-4 h-4 text-orange-500" /> Broadcast Dispatch History
        </CardTitle>
        <CardDescription className="text-xs">
          Review delivery status and read receipts of previous broadcasts
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Announcement</TableHead>
              <TableHead>Target Segment</TableHead>
              <TableHead>Dispatched By</TableHead>
              <TableHead>Sent Time</TableHead>
              <TableHead>Delivery / Reads</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {notifications.map((notif) => {
              const readRate = Math.round(
                (notif.readCount / (notif.deliveredCount || 1)) * 100
              )

              return (
                <TableRow key={notif.id}>
                  <TableCell className="max-w-xs">
                    <span className="font-semibold text-stone-900 dark:text-stone-100 block truncate">
                      {sanitizeSnippet(notif.title, 40)}
                    </span>
                    <span className="text-xs text-stone-500 block truncate">
                      {sanitizeSnippet(notif.body, 60)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs">
                      {notif.target === 'ALL'
                        ? 'All Users'
                        : notif.target === 'ACTIVE_USERS'
                        ? 'Active 7d'
                        : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-stone-500">{notif.sentBy}</TableCell>
                  <TableCell className="text-xs text-stone-500">
                    {formatDateTime(notif.sentAt)}
                  </TableCell>
                  <TableCell className="text-xs">
                    <span className="font-semibold text-stone-900 dark:text-stone-100">
                      {formatNumber(notif.deliveredCount)}
                    </span>{' '}
                    delivered
                    <span className="text-stone-500 block">({readRate}% read rate)</span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="success" className="text-[10px]">
                      {notif.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}
