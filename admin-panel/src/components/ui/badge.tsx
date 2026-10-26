import * as React from 'react'
import { cn } from '@/lib/utils'

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning' | 'orange'
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  const variants = {
    default:
      'border-orange-200 bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-400 dark:border-orange-900/60',
    orange:
      'border-orange-200 bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-400 dark:border-orange-900/60',
    secondary:
      'border-border bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700',
    destructive:
      'border-rose-200 bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400 dark:border-rose-900/60',
    outline: 'text-foreground border-border bg-card',
    success:
      'border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-900/60',
    warning:
      'border-amber-200 bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400 dark:border-amber-900/60',
  }

  return (
    <div
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none',
        variants[variant],
        className
      )}
      {...props}
    />
  )
}
