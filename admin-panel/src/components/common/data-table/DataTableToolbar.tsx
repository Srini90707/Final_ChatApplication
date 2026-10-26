import React from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'

interface DataTableToolbarProps {
  searchValue?: string
  searchPlaceholder?: string
  onSearchChange?: (val: string) => void
  toolbarActions?: React.ReactNode
}

export const DataTableToolbar: React.FC<DataTableToolbarProps> = ({
  searchValue = '',
  searchPlaceholder = 'Search records...',
  onSearchChange,
  toolbarActions,
}) => {
  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
      {onSearchChange ? (
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
          <Input
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="pl-9 bg-card"
          />
        </div>
      ) : (
        <div />
      )}

      {toolbarActions && (
        <div className="flex items-center gap-2 w-full sm:w-auto">{toolbarActions}</div>
      )}
    </div>
  )
}
