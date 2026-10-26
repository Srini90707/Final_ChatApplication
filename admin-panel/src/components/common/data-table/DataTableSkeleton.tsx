import React from 'react'
import { TableRow, TableCell } from '@/components/ui/table'

interface DataTableSkeletonProps {
  columnsCount: number
  rowsCount?: number
}

export const DataTableSkeleton: React.FC<DataTableSkeletonProps> = ({
  columnsCount,
  rowsCount = 5,
}) => {
  return (
    <>
      {Array.from({ length: rowsCount }).map((_, rowIndex) => (
        <TableRow key={`skeleton-${rowIndex}`}>
          {Array.from({ length: columnsCount }).map((_, colIndex) => (
            <TableCell key={`skeleton-col-${colIndex}`}>
              <div className="h-5 w-full max-w-[120px] rounded-md bg-stone-100 dark:bg-stone-800 animate-pulse" />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  )
}
