import { describe, it, expect } from 'vitest'
import { escapeHtml, stripHtml, sanitizeSnippet } from './sanitize'

describe('sanitize utilities', () => {
  describe('escapeHtml', () => {
    it('escapes dangerous HTML characters', () => {
      const malicious = '<script>alert("xss")</script>&foo=\'bar\''
      const escaped = escapeHtml(malicious)
      expect(escaped).not.toContain('<script>')
      expect(escaped).toContain('&lt;script&gt;')
      expect(escaped).toContain('&quot;xss&quot;')
      expect(escaped).toContain('&amp;foo=&#39;bar&#39;')
    })

    it('returns untouched strings without special characters', () => {
      expect(escapeHtml('Hello world')).toBe('Hello world')
    })
  })

  describe('stripHtml', () => {
    it('removes tags from input strings', () => {
      expect(stripHtml('<p>Hello <strong>World</strong></p>')).toBe('Hello World')
    })

    it('handles empty strings', () => {
      expect(stripHtml('')).toBe('')
    })
  })

  describe('sanitizeSnippet', () => {
    it('strips tags and trims whitespace', () => {
      expect(sanitizeSnippet('   <div>System announcement</div>   ')).toBe('System announcement')
    })

    it('truncates strings longer than maxLength and appends ellipsis', () => {
      const longText = 'This is a very long text message meant to test truncation capability'
      const snippet = sanitizeSnippet(longText, 20)
      expect(snippet).toHaveLength(23) // 20 chars + '...'
      expect(snippet.endsWith('...')).toBe(true)
    })
  })
})
