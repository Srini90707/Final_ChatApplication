import React from 'react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export type StatusType = 'success' | 'warning' | 'destructive' | 'secondary' | 'outline'

interface StatusBadgeProps {
  status: string
  variant?: StatusType
  showDot?: boolean
  className?: string
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  variant = 'secondary',
  showDot = true,
  className,
}) => {
  const dotColorMap: Record<StatusType, string> = {
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    destructive: 'bg-rose-500',
    secondary: 'bg-stone-400',
    outline: 'bg-orange-500',
  }

  return (
    <Badge variant={variant} className={cn('text-[10px] px-2 py-0.5 rounded-full inline-flex items-center', className)}>
      {showDot && (
        <span
          className={cn('w-1.5 h-1.5 rounded-full mr-1.5', dotColorMap[variant] || 'bg-stone-400')}
        />
      )}
      <span>{status}</span>
    </Badge>
  )
}
