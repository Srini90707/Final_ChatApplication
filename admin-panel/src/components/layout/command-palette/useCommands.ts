import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { LogOut, Monitor, Moon, RefreshCw, Send, Sun } from 'lucide-react'
import { NAVIGATION_ITEMS } from '@/config/navigation'
import { ROUTES } from '@/config/routes'
import { useAuth } from '@/features/auth/hooks/useAuth'
import { Theme, useTheme } from '@/hooks/useTheme'
import { PaletteCommand } from './match-commands'

const THEMES: { value: Theme; label: string; icon: PaletteCommand['icon'] }[] = [
  { value: 'light', label: 'Light theme', icon: Sun },
  { value: 'dark', label: 'Dark theme', icon: Moon },
  { value: 'system', label: 'Use system theme', icon: Monitor },
]

/** Everything the palette can do. Each command closes the palette before it runs. */
export function useCommands(close: () => void): PaletteCommand[] {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { logout } = useAuth()
  const { theme, setTheme } = useTheme()

  return useMemo(() => {
    const wrap = (run: () => void) => () => {
      close()
      run()
    }

    const goTo: PaletteCommand[] = NAVIGATION_ITEMS.map((item) => ({
      id: `go-${item.href}`,
      label: item.name,
      group: 'Go to',
      icon: item.icon,
      keywords: item.keywords,
      run: wrap(() => navigate(item.href)),
    }))

    const actions: PaletteCommand[] = [
      {
        id: 'new-broadcast',
        label: 'New broadcast',
        group: 'Actions',
        icon: Send,
        keywords: 'push notification send compose',
        run: wrap(() => navigate(ROUTES.NOTIFICATIONS)),
      },
      {
        id: 'refresh',
        label: 'Refresh all data',
        group: 'Actions',
        icon: RefreshCw,
        keywords: 'reload update',
        run: wrap(() => void queryClient.invalidateQueries()),
      },
      {
        id: 'sign-out',
        label: 'Sign out',
        group: 'Actions',
        icon: LogOut,
        keywords: 'logout exit',
        run: wrap(() => void logout()),
      },
    ]

    const themes: PaletteCommand[] = THEMES.map((t) => ({
      id: `theme-${t.value}`,
      label: t.label,
      group: 'Theme',
      icon: t.icon,
      keywords: 'appearance mode color',
      hint: theme === t.value ? 'Current' : undefined,
      run: wrap(() => setTheme(t.value)),
    }))

    return [...goTo, ...actions, ...themes]
  }, [close, navigate, queryClient, logout, theme, setTheme])
}
