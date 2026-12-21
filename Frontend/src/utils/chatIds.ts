/**
 * Canonical id of a 1:1 chat as used by the chat route and its message cache: phone numbers always
 * carry a leading "+". ('+' can arrive decoded as a space in route params, hence the trim.)
 * Shared by the route and the conversation-list prefetch so both always address the same cache.
 */
export function toChatRouteId(rawUserId?: string | null): string {
  const raw = typeof rawUserId === 'string' ? rawUserId.trim() : '';
  if (!raw) return '';
  return raw.startsWith('+') ? raw : `+${raw.replace(/^\+/, '')}`;
}
