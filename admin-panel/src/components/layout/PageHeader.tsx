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
        <h1 className="text-[length:var(--text-page-title)] font-bold tracking-[-0.02em] leading-[1.2] text-[var(--color-text-primary)]">
          {title}
        </h1>
        {description && (
          <p className="text-[length:var(--text-page-subtitle)] font-normal text-[var(--color-text-secondary)] mt-1">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2.5 flex-wrap">{actions}</div>}
    </div>
  )
}
