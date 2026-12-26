import React, { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { PaletteCommand } from './match-commands'

interface CommandListProps {
  results: PaletteCommand[]
  activeIndex: number
  onHover: (index: number) => void
}

/** Results grouped under headings, the active one kept scrolled into view. */
export function CommandList({ results, activeIndex, onHover }: CommandListProps) {
  const listRef = useRef<HTMLUListElement>(null)

  useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    active?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  if (results.length === 0) {
    return (
      <p className="px-4 py-10 text-center text-sm text-muted-foreground">
        No matching pages or actions.
      </p>
    )
  }

  return (
    <ul
      ref={listRef}
      id="palette-results"
      role="listbox"
      aria-label="Results"
      className="max-h-80 overflow-y-auto p-2"
    >
      {results.map((command, index) => {
        const showHeading = index === 0 || results[index - 1].group !== command.group
        const Icon = command.icon
        const active = index === activeIndex
        return (
          <React.Fragment key={command.id}>
            {showHeading && (
              <li
                role="presentation"
                className="px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
              >
                {command.group}
              </li>
            )}
            <li
              id={`palette-option-${command.id}`}
              role="option"
              aria-selected={active}
              onMouseMove={() => onHover(index)}
              onClick={() => command.run()}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-sm',
                active
                  ? 'bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300'
                  : 'text-foreground'
              )}
            >
              <Icon
                className={cn(
                  'h-4 w-4 shrink-0',
                  active ? 'text-orange-500' : 'text-muted-foreground'
                )}
                aria-hidden
              />
              <span className="flex-1 truncate">{command.label}</span>
              {command.hint && (
                <span className="text-[11px] text-muted-foreground">{command.hint}</span>
              )}
            </li>
          </React.Fragment>
        )
      })}
    </ul>
  )
}
