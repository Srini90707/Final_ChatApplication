import React from 'react'
import { Sparkles, ArrowRight } from 'lucide-react'

interface DemoCredentialsBannerProps {
  onAutoFill: () => void
}

export function DemoCredentialsBanner({ onAutoFill }: DemoCredentialsBannerProps) {
  return (
    <div className="rounded-2xl border border-orange-200/70 bg-gradient-to-r from-orange-50/80 to-amber-50/50 dark:border-orange-900/50 dark:bg-gradient-to-r dark:from-orange-950/30 dark:to-stone-900/40 p-3 text-xs flex items-center justify-between shadow-xs">
      <div className="flex items-center gap-2">
        <div className="w-6 h-6 rounded-lg bg-[#FF6B1A]/10 text-[#FF6B1A] flex items-center justify-center shrink-0">
          <Sparkles className="w-3.5 h-3.5" />
        </div>
        <div className="text-left">
          <span className="text-stone-500 dark:text-stone-400 block text-[10px]">Admin Account</span>
          <span className="font-semibold text-stone-800 dark:text-stone-200">narusrinivasareddy2002@gmail.com</span>
        </div>
      </div>
      <button
        type="button"
        onClick={onAutoFill}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-800 text-[#FF6B1A] dark:text-orange-400 font-semibold border border-orange-200/80 dark:border-stone-700 shadow-xs hover:bg-orange-50 dark:hover:bg-stone-750 transition-all cursor-pointer text-[11px]"
      >
        <span>Auto-Fill</span>
        <ArrowRight className="w-3 h-3" />
      </button>
    </div>
  )
}
