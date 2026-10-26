import React from 'react'

interface PageHeaderProps {
  title: string
  description?: string
  actions?: React.ReactNode
  breadcrumbs?: { label: string; href?: string }[]
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 pb-4 border-b border-border">
      <div>
        <h1 className="text-[28px] sm:text-[30px] font-semibold tracking-tight text-stone-900 dark:text-stone-100 leading-tight">
          {title}
        </h1>
        {description && <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2.5 flex-wrap">{actions}</div>}
    </div>
  )
}
