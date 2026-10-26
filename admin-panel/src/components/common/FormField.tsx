import React from 'react'
import { cn } from '@/lib/utils'

interface FormFieldProps {
  label: string
  error?: string
  hint?: string
  badge?: React.ReactNode
  required?: boolean
  children: React.ReactNode
  className?: string
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  error,
  hint,
  badge,
  required,
  children,
  className,
}) => {
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-stone-900 dark:text-stone-200 uppercase tracking-wider flex items-center gap-1.5">
          {label}
          {required && <span className="text-rose-500">*</span>}
        </label>
        {badge}
      </div>
      {children}
      {error && <p className="text-xs font-medium text-rose-500 mt-1">{error}</p>}
      {!error && hint && <p className="text-[11px] text-stone-500 mt-1">{hint}</p>}
    </div>
  )
}
