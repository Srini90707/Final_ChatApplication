import React from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { AdminUser } from '@/types'

interface SidebarProfileProps {
  user: AdminUser | null
  collapsed: boolean
  onToggleCollapse: () => void
}

export const SidebarProfile: React.FC<SidebarProfileProps> = ({
  user,
  collapsed,
  onToggleCollapse,
}) => {
  return (
    <div className="border-t border-border p-3 space-y-3">
      {!collapsed && user && (
        <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-orange-50/80 dark:bg-orange-950/40 border border-orange-100 dark:border-orange-900/40">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.name}
              className="h-9 w-9 rounded-full object-cover border border-orange-200"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-orange-100 dark:bg-orange-900/60 text-orange-600 dark:text-orange-300 font-bold text-xs">
              {user.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="truncate flex-1">
            <p className="text-[13px] font-semibold text-[#172033] dark:text-stone-100 truncate leading-[1.4]">
              {user.name}
            </p>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold tracking-wide uppercase bg-orange-200/60 text-orange-800 dark:bg-orange-900/60 dark:text-orange-300">
                {user.role}
              </span>
            </div>
          </div>
        </div>
      )}

      <button
        onClick={onToggleCollapse}
        className="hidden md:flex w-full items-center justify-center gap-2 rounded-xl py-2 text-xs font-medium text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {collapsed ? (
          <ChevronRight className="h-4 w-4" />
        ) : (
          <>
            <ChevronLeft className="h-4 w-4" />
            <span>Collapse Sidebar</span>
          </>
        )}
      </button>
    </div>
  )
}
