/**
 * Utility functions to sanitize and safely format user-generated content in the UI.
 */

const HTML_ENTITY_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '/': '&#x2F;',
}

/**
 * Escapes unsafe HTML characters to prevent XSS injection.
 */
export const escapeHtml = (str: string): string => {
  return str.replace(/[&<>"'/]/g, (match) => HTML_ENTITY_MAP[match] || match)
}

/**
 * Strips HTML tags from a string.
 */
export const stripHtml = (str: string): string => {
  return str.replace(/<[^>]*>?/gm, '')
}

/**
 * Sanitizes and truncates a string safely for preview tables/cards.
 */
export const sanitizeSnippet = (text: string, maxLength = 100): string => {
  if (!text) return ''
  const stripped = stripHtml(text).trim()
  if (stripped.length <= maxLength) return stripped
  return `${stripped.slice(0, maxLength)}...`
}
