import React, { useState, useMemo } from 'react'
import { ColumnDef } from '@tanstack/react-table'
import { User, Globe, Clock } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { DataTable } from '@/components/common/DataTable'
import { useAuditLogs } from '../hooks/useAuditLogs'
import { AuditLog, PaginationParams } from '@/types'
import { formatDateTime } from '@/lib/formatters'
import { useDebounce } from '@/hooks/useDebounce'
import { ServerFeatureState } from '@/components/common/ServerFeatureState'

const getActionBadgeClass = (action: string): string => {
  const act = action.toUpperCase()
  if (
    act.includes('DELETE') ||
    act.includes('BAN') ||
    act.includes('REMOVE') ||
    act.includes('PURGE')
  ) {
    return 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border-rose-200 dark:border-rose-900/60'
  }
  if (
    act.includes('CREATE') ||
    act.includes('ADD') ||
    act.includes('ENABLE') ||
    act.includes('LOGIN')
  ) {
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60'
  }
  return 'bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-400 border-orange-200 dark:border-orange-900/60'
}

export const AuditLogsPage: React.FC = () => {
  const [params, setParams] = useState<PaginationParams>({
    page: 1,
    limit: 10,
    search: '',
  })

  const [searchInput, setSearchInput] = useState('')
  const debouncedSearch = useDebounce(searchInput, 300)

  React.useEffect(() => {
    setParams((prev) => ({ ...prev, search: debouncedSearch, page: 1 }))
  }, [debouncedSearch])

  const { data: logsData, isLoading, error, refetch } = useAuditLogs(params)

  const columns = useMemo<ColumnDef<AuditLog>[]>(
    () => [
      {
        accessorKey: 'action',
        header: 'Event Action',
        cell: ({ row }) => (
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-semibold border ${getActionBadgeClass(
              row.original.action
            )}`}
          >
            {row.original.action}
          </span>
        ),
      },
      {
        accessorKey: 'target',
        header: 'Target Entity',
        cell: ({ row }) => (
          <span className="font-semibold text-stone-900 dark:text-stone-100 text-sm block truncate max-w-[200px]">
            {row.original.target}
          </span>
        ),
      },
      {
        accessorKey: 'details',
        header: 'Action Details',
        cell: ({ row }) => (
          <span className="text-xs text-stone-500 block truncate max-w-xs">
            {row.original.details}
          </span>
        ),
      },
      {
        accessorKey: 'adminName',
        header: 'Executed By',
        cell: ({ row }) => (
          <div className="flex items-center gap-2 text-xs">
            <User className="w-3.5 h-3.5 text-stone-400" />
            <div>
              <span className="font-medium text-stone-900 dark:text-stone-100 block">
                {row.original.adminName}
              </span>
              <span className="text-[11px] text-stone-400 block">{row.original.adminEmail}</span>
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'ipAddress',
        header: 'Origin IP',
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 text-xs text-stone-500 font-mono">
            <Globe className="w-3 h-3 text-stone-400" />
            <span>{row.original.ipAddress ? row.original.ipAddress.split(' ')[0] : '—'}</span>
          </div>
        ),
      },
      {
        accessorKey: 'createdAt',
        header: 'Timestamp',
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5 text-xs text-stone-500">
            <Clock className="w-3.5 h-3.5 text-stone-400" />
            <span>{formatDateTime(row.original.createdAt)}</span>
          </div>
        ),
      },
    ],
    []
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin Audit Logs"
        description="Who did what in the admin console, and when."
      />

      {error && !logsData ? (
        <ServerFeatureState feature="Audit logs" error={error} onRetry={() => void refetch()} />
      ) : (
        <DataTable
          columns={columns}
          data={logsData?.items || []}
          totalItems={logsData?.totalItems || 0}
          totalPages={logsData?.totalPages || 1}
          currentPage={params.page}
          pageSize={params.limit}
          onPageChange={(page) => setParams((prev) => ({ ...prev, page }))}
          onPageSizeChange={(limit) => setParams((prev) => ({ ...prev, limit, page: 1 }))}
          searchValue={searchInput}
          onSearchChange={setSearchInput}
          searchPlaceholder="Filter audit logs by admin, action, or target..."
          isLoading={isLoading}
        />
      )}
    </div>
  )
}
