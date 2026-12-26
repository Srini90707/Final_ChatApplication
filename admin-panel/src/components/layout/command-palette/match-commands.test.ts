import { describe, expect, it } from 'vitest'
import { Bell } from 'lucide-react'
import { matchCommands, PaletteCommand } from './match-commands'

const cmd = (id: string, label: string, keywords = ''): PaletteCommand => ({
  id,
  label,
  group: 'Go to',
  icon: Bell,
  keywords,
  run: () => {},
})

const COMMANDS = [
  cmd('dash', 'Dashboard', 'overview stats'),
  cmd('broadcast', 'Broadcast', 'push notification'),
  cmd('new', 'New broadcast', 'send push'),
  cmd('settings', 'Settings', 'password theme'),
]

describe('matchCommands', () => {
  it('returns everything for an empty query', () => {
    expect(matchCommands(COMMANDS, '  ')).toHaveLength(4)
  })

  it('matches keywords, not only labels', () => {
    expect(matchCommands(COMMANDS, 'password').map((c) => c.id)).toEqual(['settings'])
  })

  it('needs every word, in any order', () => {
    expect(matchCommands(COMMANDS, 'push send').map((c) => c.id)).toEqual(['new'])
  })

  it('ranks labels that start with the query first', () => {
    expect(matchCommands(COMMANDS, 'broad').map((c) => c.id)).toEqual(['broadcast', 'new'])
  })

  it('is case-insensitive', () => {
    expect(matchCommands(COMMANDS, 'DASH').map((c) => c.id)).toEqual(['dash'])
  })
})
