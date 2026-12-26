import type { LucideIcon } from 'lucide-react'

export type CommandGroup = 'Go to' | 'Actions' | 'Theme'

export interface PaletteCommand {
  id: string
  label: string
  group: CommandGroup
  icon: LucideIcon
  keywords?: string
  /** Shown on the right, e.g. "Current" for the active theme */
  hint?: string
  run: () => void
}

/**
 * Commands whose label or keywords contain every word typed, in any order. Labels that start
 * with the query rank first; otherwise the original order (grouped) is kept.
 */
export function matchCommands(commands: PaletteCommand[], query: string): PaletteCommand[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return commands

  const scored = commands
    .map((command, index) => {
      const label = command.label.toLowerCase()
      const haystack = `${label} ${command.group.toLowerCase()} ${(command.keywords ?? '').toLowerCase()}`
      if (!words.every((w) => haystack.includes(w))) return null
      const score = label.startsWith(words[0]) ? 0 : label.includes(words[0]) ? 1 : 2
      return { command, score, index }
    })
    .filter(
      (entry): entry is { command: PaletteCommand; score: number; index: number } => entry !== null
    )

  scored.sort((a, b) => a.score - b.score || a.index - b.index)
  return scored.map((entry) => entry.command)
}
