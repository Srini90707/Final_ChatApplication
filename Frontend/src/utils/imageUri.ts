import { serverConfigService } from '@/services/config/serverConfigService';

/**
 * Turns a profile/group photo value from the server into an `<Image source={{ uri }}>` URI.
 *
 * Photos are stored in S3 and the API returns a short path such as `/avatars/<uuid>.jpg`
 * (resolved against the current server; the server redirects to the bucket/CDN). Absolute and
 * local URIs pass through unchanged. Older servers and cached data may still hold raw base64
 * JPEG data, which is wrapped in a data URI.
 */
export function toImageUri(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const value = raw.trim();
  if (!value) return undefined;

  if (/^(https?:|data:|file:|content:|blob:|ph:)/i.test(value)) {
    return value;
  }
  if (value.startsWith('/')) {
    return `${serverConfigService.getBaseUrl().replace(/\/+$/, '')}${value}`;
  }
  return `data:image/jpeg;base64,${value}`;
}
