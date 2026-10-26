import React from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/select'
import { PAGE_SIZE_OPTIONS } from '@/config/constants'

interface DataTablePaginationProps {
  currentPage: number
  totalPages: number
  pageSize: number
  totalItems: number
  isLoading?: boolean
  onPageChange?: (page: number) => void
  onPageSizeChange?: (size: number) => void
}

export const DataTablePagination: React.FC<DataTablePaginationProps> = ({
  currentPage,
  totalPages,
  pageSize,
  totalItems,
  isLoading,
  onPageChange,
  onPageSizeChange,
}) => {
  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-1 text-sm text-stone-500">
      <div className="flex items-center gap-2">
        <span>Rows per page:</span>
        {onPageSizeChange ? (
          <div className="w-20">
            <Select
              value={String(pageSize)}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="h-8 py-0 text-xs"
            >
              {PAGE_SIZE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </Select>
          </div>
        ) : (
          <span className="font-medium text-stone-900 dark:text-stone-100">{pageSize}</span>
        )}
        <span className="ml-2">
          Total <strong className="text-stone-900 dark:text-stone-100">{totalItems}</strong> records
        </span>
      </div>

      <div className="flex items-center gap-2">
        <span>
          Page <strong className="text-stone-900 dark:text-stone-100">{currentPage}</strong> of{' '}
          <strong className="text-stone-900 dark:text-stone-100">{totalPages}</strong>
        </span>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => onPageChange?.(currentPage - 1)}
            disabled={currentPage <= 1 || isLoading}
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            onClick={() => onPageChange?.(currentPage + 1)}
            disabled={currentPage >= totalPages || isLoading}
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
