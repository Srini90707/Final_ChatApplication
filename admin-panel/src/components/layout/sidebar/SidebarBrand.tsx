import React from 'react'
import { Sparkles, X } from 'lucide-react'

interface SidebarBrandProps {
  collapsed: boolean
  onMobileClose: () => void
}

export const SidebarBrand: React.FC<SidebarBrandProps> = ({ collapsed, onMobileClose }) => {
  return (
    <div className="flex h-16 items-center justify-between px-4 border-b border-border">
      <div className="flex items-center gap-3 overflow-hidden">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-orange-600 via-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/20">
          <Sparkles className="h-5 w-5 fill-current" />
        </div>
        {!collapsed && (
          <div className="flex flex-col truncate">
            <span className="text-[length:var(--text-brand-title)] font-bold tracking-tight text-[var(--color-text-primary)] leading-tight">
              ChatApp
            </span>
            <span className="text-[length:var(--text-brand-subtitle)] font-semibold text-orange-600 dark:text-orange-400 uppercase tracking-[0.12em]">
              Admin Console
            </span>
          </div>
        )}
      </div>

      <button
        onClick={onMobileClose}
        className="md:hidden p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
        aria-label="Close mobile sidebar"
      >
        <X className="w-5 h-5" />
      </button>
    </div>
  )
}
