import { describe, expect, it } from 'vitest'
import { callOutcomeLabel, formatUptime, parseRangeDays, percentChange, percentOf } from './metrics'

describe('dashboard metrics', () => {
  it('computes period-over-period change', () => {
    expect(percentChange(150, 100)).toBe(50)
    expect(percentChange(90, 120)).toBe(-25)
    expect(percentChange(1, 3)).toBe(-66.7)
  })

  it('has no percentage when the previous period was empty', () => {
    expect(percentChange(0, 0)).toBe(0)
    expect(percentChange(12, 0)).toBeNull()
  })

  it('accepts only the offered ranges from the URL', () => {
    expect(parseRangeDays('30')).toBe(30)
    expect(parseRangeDays('13')).toBe(7)
    expect(parseRangeDays(null)).toBe(7)
    expect(parseRangeDays('abc')).toBe(7)
  })

  it('formats uptime compactly', () => {
    expect(formatUptime(59)).toBe('0m')
    expect(formatUptime(3 * 3600 + 5 * 60)).toBe('3h 5m')
    expect(formatUptime(2 * 86_400 + 7 * 3600)).toBe('2d 7h')
  })

  it('caps shares at 100 and needs a known maximum', () => {
    expect(percentOf(512, 1024)).toBe(50)
    expect(percentOf(2048, 1024)).toBe(100)
    expect(percentOf(5, null)).toBeNull()
    expect(percentOf(null, 10)).toBeNull()
  })

  it('labels call outcomes in plain words', () => {
    expect(callOutcomeLabel('ENDED')).toBe('Completed')
    expect(callOutcomeLabel('SOMETHING')).toBe('Something')
  })
})
