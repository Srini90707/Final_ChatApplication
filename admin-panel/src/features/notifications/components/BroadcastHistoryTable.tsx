import React, { useMemo, useState } from 'react'
import { Clock, Search, Eye, X, ChevronLeft, ChevronRight, Inbox } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { BroadcastNotification } from '@/types'
import { formatDateTime, formatNumber } from '@/lib/formatters'
import { sanitizeSnippet } from '@/lib/sanitize'

interface BroadcastHistoryTableProps {
  notifications: BroadcastNotification[]
}

const PAGE_SIZE = 5

const STATUS_BADGE_MAP: Record<
  BroadcastNotification['status'],
  { label: string; className: string }
> = {
  SENT: {
    label: 'Sent',
    className:
      'bg-emerald-50 text-[#16A34A] border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800/60',
  },
  SCHEDULED: {
    label: 'Scheduled',
    className:
      'bg-amber-50 text-[#D97706] border-amber-200 dark:bg-amber-950/40 dark:border-amber-800/60',
  },
  FAILED: {
    label: 'Failed',
    className:
      'bg-red-50 text-[#DC2626] border-red-200 dark:bg-red-950/40 dark:border-red-800/60',
  },
}

const TARGET_LABEL_MAP: Record<BroadcastNotification['target'], string> = {
  ALL: 'All Users',
  ACTIVE_USERS: 'Active Users',
  INACTIVE_30_DAYS: 'Inactive Users',
}

export const BroadcastHistoryTable: React.FC<BroadcastHistoryTableProps> = ({
  notifications,
}) => {
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedNotification, setSelectedNotification] = useState<BroadcastNotification | null>(
    null
  )

  const filteredNotifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return notifications.filter((item) => {
      const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.body.toLowerCase().includes(q) ||
        item.sentBy.toLowerCase().includes(q)
      return matchesStatus && matchesSearch
    })
  }, [notifications, searchQuery, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filteredNotifications.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedItems = filteredNotifications.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  )

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value)
    setCurrentPage(1)
  }

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setStatusFilter(e.target.value)
    setCurrentPage(1)
  }

  return (
    <>
      <Card className="border-[#E2E8F0] dark:border-stone-800 bg-white dark:bg-stone-900 shadow-xs rounded-xl">
        <CardHeader className="pb-4 border-b border-slate-100 dark:border-stone-800/80">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle className="text-base font-semibold text-[#172033] dark:text-stone-100 flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 dark:bg-stone-800 text-[#64748B]">
                  <Clock className="w-3.5 h-3.5" />
                </span>
                Broadcast Dispatch History
              </CardTitle>
              <CardDescription className="text-xs text-[#64748B] dark:text-stone-400 mt-1">
                Review delivery status and read receipts of previous broadcasts
              </CardDescription>
            </div>

            {/* Search & Status Filter */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative w-full sm:w-56">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#64748B]" />
                <Input
                  value={searchQuery}
                  onChange={handleSearchChange}
                  placeholder="Search broadcasts..."
                  aria-label="Search broadcast history"
                  className="pl-8 h-8 text-xs focus-visible:ring-[#F97316]/30 focus-visible:border-[#F97316]"
                />
              </div>
              <Select
                value={statusFilter}
                onChange={handleStatusChange}
                aria-label="Filter by delivery status"
                className="h-8 text-xs w-full sm:w-36 focus-visible:ring-[#F97316]/30 focus-visible:border-[#F97316]"
              >
                <option value="ALL">All Statuses</option>
                <option value="SENT">Sent</option>
                <option value="SCHEDULED">Scheduled</option>
                <option value="FAILED">Failed</option>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {paginatedItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 dark:bg-stone-800 text-[#64748B] mb-3">
                <Inbox className="h-5 w-5" />
              </div>
              <p className="text-sm font-medium text-[#172033] dark:text-stone-200">
                No broadcasts found
              </p>
              <p className="text-xs text-[#64748B] dark:text-stone-400 mt-1 max-w-sm">
                {searchQuery || statusFilter !== 'ALL'
                  ? 'Try adjusting your search query or status filter.'
                  : 'Sent announcements and scheduled notifications will appear here.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#F8FAFC] dark:bg-stone-900/60 hover:bg-[#F8FAFC]">
                    <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Notification Title
                    </TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Target Audience
                    </TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Sent Date
                    </TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Recipients
                    </TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Delivery Status
                    </TableHead>
                    <TableHead className="text-right text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedItems.map((notif) => {
                    const readRate = Math.round(
                      (notif.readCount / (notif.deliveredCount || 1)) * 100
                    )
                    const statusStyle = STATUS_BADGE_MAP[notif.status] || STATUS_BADGE_MAP.SENT

                    return (
                      <TableRow
                        key={notif.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-stone-800/40 transition-colors"
                      >
                        <TableCell className="max-w-[260px] py-3">
                          <span className="font-medium text-sm text-[#172033] dark:text-stone-100 block truncate">
                            {sanitizeSnippet(notif.title, 45)}
                          </span>
                          <span className="text-xs text-[#64748B] dark:text-stone-400 block truncate mt-0.5">
                            {sanitizeSnippet(notif.body, 65)}
                          </span>
                        </TableCell>
                        <TableCell className="py-3">
                          <Badge
                            variant="outline"
                            className="text-xs font-medium bg-[#F8FAFC] text-[#172033] border-[#E2E8F0] dark:bg-stone-800 dark:text-stone-200 dark:border-stone-700"
                          >
                            {TARGET_LABEL_MAP[notif.target] || notif.target}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-[#64748B] dark:text-stone-400 py-3 whitespace-nowrap">
                          {formatDateTime(notif.sentAt)}
                        </TableCell>
                        <TableCell className="text-xs py-3 whitespace-nowrap">
                          <span className="font-semibold text-[#172033] dark:text-stone-100">
                            {formatNumber(notif.deliveredCount)}
                          </span>{' '}
                          <span className="text-[#64748B]">({readRate}% read)</span>
                        </TableCell>
                        <TableCell className="py-3">
                          <Badge variant="outline" className={`text-[11px] font-medium ${statusStyle.className}`}>
                            {statusStyle.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right py-3">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedNotification(notif)}
                            title="View broadcast details"
                            aria-label={`View details for ${notif.title}`}
                            className="h-7 px-2 text-xs text-[#64748B] hover:text-[#172033]"
                          >
                            <Eye className="w-3.5 h-3.5 mr-1" /> Details
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Pagination Footer */}
          {filteredNotifications.length > PAGE_SIZE && (
            <div className="flex items-center justify-between border-t border-slate-100 dark:border-stone-800 px-4 py-3 text-xs text-[#64748B]">
              <span>
                Showing {(safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredNotifications.length)} of{' '}
                {filteredNotifications.length}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="h-7 px-2 text-xs"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
                <span className="px-2 font-medium text-[#172033] dark:text-stone-200">
                  {safePage} / {totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="h-7 px-2 text-xs"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* View Details Modal */}
      {selectedNotification && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="broadcast-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-lg rounded-xl border border-[#E2E8F0] bg-white dark:border-stone-800 dark:bg-stone-900 p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="broadcast-detail-title"
                  className="text-base font-semibold text-[#172033] dark:text-stone-100"
                >
                  {selectedNotification.title}
                </h3>
                <p className="text-xs text-[#64748B] dark:text-stone-400 mt-0.5">
                  Sent by {selectedNotification.sentBy} on {formatDateTime(selectedNotification.sentAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNotification(null)}
                className="text-[#64748B] hover:text-[#172033] p-1"
                aria-label="Close details modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] dark:border-stone-800 dark:bg-stone-950/40 p-3.5 text-sm text-[#172033] dark:text-stone-200 leading-relaxed">
              {selectedNotification.body}
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg border border-[#E2E8F0] dark:border-stone-800 p-2.5">
                <span className="text-[#64748B] block">Target</span>
                <span className="font-semibold text-[#172033] dark:text-stone-100 mt-0.5 block">
                  {TARGET_LABEL_MAP[selectedNotification.target] || selectedNotification.target}
                </span>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] dark:border-stone-800 p-2.5">
                <span className="text-[#64748B] block">Delivered</span>
                <span className="font-semibold text-[#172033] dark:text-stone-100 mt-0.5 block">
                  {formatNumber(selectedNotification.deliveredCount)}
                </span>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] dark:border-stone-800 p-2.5">
                <span className="text-[#64748B] block">Reads</span>
                <span className="font-semibold text-[#172033] dark:text-stone-100 mt-0.5 block">
                  {formatNumber(selectedNotification.readCount)}
                </span>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelectedNotification(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
