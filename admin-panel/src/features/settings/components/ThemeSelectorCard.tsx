import React from 'react'
import { Palette, Sun, Moon, Laptop, LucideIcon } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { useTheme, Theme } from '@/hooks/useTheme'
import { cn } from '@/lib/utils'

interface ThemeOption {
  key: Theme
  label: string
  icon: LucideIcon
  iconColor: string
}

const THEME_OPTIONS: ThemeOption[] = [
  { key: 'light', label: 'Light Mode', icon: Sun, iconColor: 'text-orange-500' },
  { key: 'dark', label: 'Dark Mode', icon: Moon, iconColor: 'text-stone-300' },
  { key: 'system', label: 'System Default', icon: Laptop, iconColor: 'text-stone-400' },
]

export const ThemeSelectorCard: React.FC = () => {
  const { theme, setTheme } = useTheme()

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Palette className="w-4 h-4 text-orange-500" /> Theme & Appearance
        </CardTitle>
        <CardDescription className="text-xs">
          Select your preferred interface color mode
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 gap-4">
          {THEME_OPTIONS.map(({ key, label, icon: Icon, iconColor }) => {
            const isSelected = theme === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTheme(key)}
                className={cn(
                  'flex flex-col items-center justify-center p-4 rounded-xl border-2 transition-all cursor-pointer',
                  isSelected
                    ? 'border-orange-500 bg-orange-50/70 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 font-semibold shadow-xs'
                    : 'border-border hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-500'
                )}
              >
                <Icon className={cn('w-6 h-6 mb-2', iconColor)} />
                <span className="text-xs font-semibold">{label}</span>
              </button>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
