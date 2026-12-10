import React from 'react'
import { NavLink } from 'react-router-dom'
import { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface NavItem {
  name: string
  href: string
  icon: LucideIcon
}

interface SidebarNavProps {
  items: NavItem[]
  collapsed: boolean
  onItemClick: () => void
}

export const SidebarNav: React.FC<SidebarNavProps> = ({ items, collapsed, onItemClick }) => {
  return (
    <div className="px-3 py-4 space-y-1.5">
      {items.map((item) => {
        const Icon = item.icon
        return (
          <NavLink
            key={item.name}
            to={item.href}
            onClick={onItemClick}
            className={({ isActive }) =>
              cn(
                'group flex items-center rounded-xl px-3 py-2.5 text-[length:var(--text-nav-item)] font-medium leading-[1.4] transition-all duration-150 relative',
                isActive
                  ? 'bg-[#FFF1E6] text-[#EA580C] dark:bg-orange-950/60 dark:text-orange-400 font-semibold'
                  : 'text-[var(--color-text-secondary)] hover:bg-[#F8FAFC] dark:hover:bg-stone-800/80 hover:text-[var(--color-text-primary)]',
                collapsed && 'justify-center px-2'
              )
            }
            title={collapsed ? item.name : undefined}
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-orange-500" />
                )}
                <Icon
                  className={cn(
                    'h-5 w-5 shrink-0 transition-colors',
                    isActive
                      ? 'text-orange-500 dark:text-orange-400'
                      : 'text-stone-400 group-hover:text-stone-700 dark:group-hover:text-stone-200',
                    !collapsed && 'mr-3'
                  )}
                  strokeWidth={1.75}
                />
                {!collapsed && <span className="truncate">{item.name}</span>}
              </>
            )}
          </NavLink>
        )
      })}
    </div>
  )
}
