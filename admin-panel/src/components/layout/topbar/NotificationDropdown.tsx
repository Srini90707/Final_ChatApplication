import React from 'react'
import { Link } from 'react-router-dom'
import { Bell, CheckCircle, Sliders } from 'lucide-react'
import { ROUTES } from '@/config/routes'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export const NotificationDropdown: React.FC = () => {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="p-2 rounded-xl text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 transition-colors relative"
        aria-label="View notifications"
      >
        <Bell className="h-4.5 w-4.5" />
        <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-orange-500 ring-2 ring-background" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="right" className="w-80 p-2">
        <div className="flex items-center justify-between px-2 py-1.5">
          <span className="text-xs font-semibold text-stone-900 dark:text-stone-100">
            Notifications
          </span>
          <span className="text-[11px] text-orange-600 dark:text-orange-400 font-medium">
            1 unread
          </span>
        </div>
        <DropdownMenuSeparator />
        <div className="space-y-1 py-1">
          <div className="p-2 rounded-lg hover:bg-stone-50 dark:hover:bg-stone-800 cursor-pointer transition-colors text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle className="w-3.5 h-3.5" />
              Automated Database Backup
            </div>
            <p className="text-stone-500 mt-0.5">Snapshot successfully saved to cloud bucket.</p>
            <span className="text-[10px] text-stone-400 mt-1 block">3h ago</span>
          </div>
        </div>
        <DropdownMenuSeparator />
        <Link
          to={ROUTES.APP_CONFIG}
          className="flex items-center justify-center gap-1 p-1.5 text-xs font-medium text-orange-600 hover:text-orange-700"
        >
          <Sliders className="w-3 h-3 mr-1" /> Manage App Configuration
        </Link>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
