import { describe, it, expect } from 'vitest'
import {
  formatDate,
  formatDateTime,
  formatRelativeTime,
  formatNumber,
  formatCompactNumber,
  formatBytes,
} from './formatters'

describe('formatters', () => {
  describe('formatDate', () => {
    it('returns placeholder for null or undefined', () => {
      expect(formatDate(null)).toBe('—')
      expect(formatDate(undefined)).toBe('—')
      expect(formatDate('')).toBe('—')
    })

    it('returns placeholder for invalid date', () => {
      expect(formatDate('invalid-date')).toBe('—')
    })

    it('formats valid date correctly', () => {
      const result = formatDate('2026-03-15T12:00:00Z')
      expect(result).toContain('2026')
      expect(result).toContain('Mar')
    })
  })

  describe('formatDateTime', () => {
    it('returns placeholder for null or invalid date', () => {
      expect(formatDateTime(null)).toBe('—')
      expect(formatDateTime('invalid')).toBe('—')
    })

    it('formats valid date-time correctly', () => {
      const result = formatDateTime('2026-03-15T12:00:00Z')
      expect(result).toContain('2026')
      expect(result).toMatch(/\d{1,2}:\d{2}/)
    })
  })

  describe('formatRelativeTime', () => {
    it('returns placeholder for null or invalid date', () => {
      expect(formatRelativeTime(null)).toBe('—')
      expect(formatRelativeTime('not-a-date')).toBe('—')
    })

    it('handles recent time', () => {
      const now = new Date().toISOString()
      expect(formatRelativeTime(now)).toBe('Just now')
    })
  })

  describe('formatNumber & formatCompactNumber', () => {
    it('formats numbers with comma separators', () => {
      expect(formatNumber(1250000)).toBe('1,250,000')
      expect(formatNumber(0)).toBe('0')
      expect(formatNumber(null)).toBe('0')
    })

    it('formats compact numbers', () => {
      expect(formatCompactNumber(1500)).toMatch(/1\.5K|1,500/)
      expect(formatCompactNumber(0)).toBe('0')
    })
  })

  describe('formatBytes', () => {
    it('formats zero bytes', () => {
      expect(formatBytes(0)).toBe('0 Bytes')
    })

    it('formats kilobytes and megabytes', () => {
      expect(formatBytes(1024)).toBe('1 KB')
      expect(formatBytes(1048576)).toBe('1 MB')
      expect(formatBytes(1073741824)).toBe('1 GB')
    })
  })
})
