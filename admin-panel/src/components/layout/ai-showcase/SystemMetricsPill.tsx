import React from 'react'
import { Activity, ShieldCheck, Zap } from 'lucide-react'

export function SystemMetricsPill() {
  return (
    <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 z-20 pointer-events-none select-none w-full max-w-md px-4">
      <div className="flex items-center justify-between gap-3 px-4 py-2 rounded-2xl backdrop-blur-xl bg-white/90 dark:bg-stone-900/90 border border-stone-200/80 dark:border-stone-800 shadow-[0_12px_32px_rgba(0,0,0,0.08)] text-[11px] font-medium text-stone-600 dark:text-stone-300">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="font-semibold text-stone-900 dark:text-stone-100">99.99%</span>
          <span className="text-stone-400">Uptime</span>
        </div>

        <div className="h-3 w-px bg-stone-200 dark:bg-stone-800" />

        <div className="flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-amber-500" />
          <span className="font-semibold text-stone-900 dark:text-stone-100">14ms</span>
          <span className="text-stone-400">Latency</span>
        </div>

        <div className="h-3 w-px bg-stone-200 dark:bg-stone-800" />

        <div className="flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-sky-500" />
          <span className="font-semibold text-stone-900 dark:text-stone-100">E2EE</span>
          <span className="text-stone-400">Mesh</span>
        </div>
      </div>
    </div>
  )
}
