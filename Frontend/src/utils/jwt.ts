/**
 * Reads the expiry ("exp", seconds since epoch) of a JWT without verifying it. Used only to refresh
 * an access token shortly BEFORE it expires; the server still verifies every token.
 */
const expiryCache = new Map<string, number | null>();

function base64UrlDecode(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  return globalThis.atob(padded);
}

export function getJwtExpiryMs(token: string | null | undefined): number | null {
  if (!token) return null;
  const cached = expiryCache.get(token);
  if (cached !== undefined) return cached;

  let expiry: number | null = null;
  try {
    const payload = token.split('.')[1];
    if (payload) {
      const exp = JSON.parse(base64UrlDecode(payload))?.exp;
      expiry = typeof exp === 'number' && Number.isFinite(exp) ? exp * 1000 : null;
    }
  } catch {
    expiry = null;
  }

  if (expiryCache.size > 20) expiryCache.clear();
  expiryCache.set(token, expiry);
  return expiry;
}

/** True when the token is known to expire within `withinMs` (unknown expiry => false). */
export function isJwtExpiringSoon(token: string | null | undefined, withinMs: number): boolean {
  const expiry = getJwtExpiryMs(token);
  return expiry !== null && expiry - Date.now() <= withinMs;
}
