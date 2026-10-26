import React from 'react'
import { Inbox, LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon?: LucideIcon
  title: string
  description?: string
  actionLabel?: string
  onAction?: () => void
  className?: string
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  actionLabel,
  onAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center p-8 text-center rounded-2xl border border-dashed border-border bg-stone-50/50 dark:bg-stone-900/30 my-4',
        className
      )}
    >
      <div className="p-3 bg-orange-50 dark:bg-orange-950/60 rounded-2xl text-orange-500 mb-3 border border-orange-100 dark:border-orange-900/40">
        <Icon className="w-8 h-8" strokeWidth={1.75} />
      </div>
      <h3 className="text-base font-semibold text-stone-900 dark:text-stone-100">{title}</h3>
      {description && <p className="text-sm text-stone-500 dark:text-stone-400 max-w-sm mt-1">{description}</p>}
      {actionLabel && onAction && (
        <Button onClick={onAction} size="sm" className="mt-4">
          {actionLabel}
        </Button>
      )}
    </div>
  )
}
