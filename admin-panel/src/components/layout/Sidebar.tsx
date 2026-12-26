import React from 'react'
import { cn } from '@/lib/utils'
import { NAVIGATION_ITEMS } from '@/config/navigation'
import { useAuthStore } from '@/features/auth/store/useAuthStore'
import { SidebarBrand } from './sidebar/SidebarBrand'
import { SidebarNav } from './sidebar/SidebarNav'
import { SidebarProfile } from './sidebar/SidebarProfile'

interface SidebarProps {
  collapsed: boolean
  onToggleCollapse: () => void
  mobileOpen: boolean
  onMobileClose: () => void
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onMobileClose,
}) => {
  const { user } = useAuthStore()

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <SidebarBrand collapsed={collapsed} onMobileClose={onMobileClose} />
        <SidebarNav items={NAVIGATION_ITEMS} collapsed={collapsed} onItemClick={onMobileClose} />
      </div>
      <SidebarProfile user={user} collapsed={collapsed} onToggleCollapse={onToggleCollapse} />
    </div>
  )

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs md:hidden animate-in fade-in duration-200"
          onClick={onMobileClose}
        />
      )}

      {/* Mobile Drawer */}
      {mobileOpen && (
        <aside className="fixed inset-y-0 left-0 z-50 w-64 bg-card border-r border-border shadow-xl md:hidden animate-in slide-in-from-left duration-200">
          {sidebarContent}
        </aside>
      )}

      {/* Desktop Persistent Sidebar */}
      <aside
        className={cn(
          'hidden md:block shrink-0 bg-card border-r border-border transition-all duration-200 ease-in-out',
          collapsed ? 'w-18' : 'w-64'
        )}
      >
        {sidebarContent}
      </aside>
    </>
  )
}
