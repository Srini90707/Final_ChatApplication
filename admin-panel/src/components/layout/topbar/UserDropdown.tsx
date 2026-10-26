import React from 'react'
import { LogOut, User, ShieldCheck } from 'lucide-react'
import { AdminUser } from '@/types'
import { ROUTES } from '@/config/routes'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface UserDropdownProps {
  user: AdminUser | null
  onLogout: () => void
}

export const UserDropdown: React.FC<UserDropdownProps> = ({ user, onLogout }) => {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex items-center gap-2 p-1 pl-2 rounded-full hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
        aria-label="User profile menu"
      >
        {user?.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={user.name}
            className="h-8 w-8 rounded-full object-cover ring-2 ring-orange-500/20"
          />
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-tr from-orange-500 to-amber-600 text-white font-bold text-xs shadow-xs">
            {user?.name?.slice(0, 2).toUpperCase() || 'AD'}
          </div>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="right" className="w-56">
        <div className="p-2">
          <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
            {user?.name || 'Administrator'}
          </p>
          <p className="text-xs text-stone-500 truncate">{user?.email || 'admin@chatapp.io'}</p>
          <div className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-orange-600 dark:text-orange-400">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{user?.role || 'SUPER_ADMIN'}</span>
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => (window.location.href = ROUTES.SETTINGS)}>
          <User className="mr-2 h-4 w-4" /> Profile & Settings
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onLogout} destructive>
          <LogOut className="mr-2 h-4 w-4" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
