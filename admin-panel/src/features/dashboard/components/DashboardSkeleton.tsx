import React from 'react'
import { cn } from '@/lib/utils'

function Block({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-2xl border border-border bg-card', className)} />
}

/** First load only: the page's real layout in outline, so nothing jumps when data arrives. */
export function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <Block key={i} className="h-[148px]" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Block className="h-[380px] lg:col-span-2" />
        <Block className="h-[380px]" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Block className="h-[340px]" />
        <Block className="h-[340px]" />
      </div>
    </div>
  )
}
