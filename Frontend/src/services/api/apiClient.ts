import { API_CONFIG, AUTH_ENDPOINTS } from '@/config/api';
import { serverConfigService } from '@/services/config/serverConfigService';
import { storageService } from '@/services/storage/storageService';
import { isJwtExpiringSoon } from '@/utils/jwt';
import { ApiError } from './apiError';

/** Refresh the access token when it has less than this long left. */
const TOKEN_REFRESH_LEEWAY_MS = 60_000;
/** Debug builds flag requests slower than this with console.warn. */
const SLOW_REQUEST_MS = 2000;

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined>;
  requiresAuth?: boolean;
  timeoutMs?: number;
  _retry?: boolean;
}

class ApiClient {
  private baseUrl: string;
  private refreshPromise: Promise<string | null> | null = null;
  private onSessionExpiredCallback?: () => void;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl || serverConfigService.getBaseUrl();

    // Dynamically update baseUrl whenever server configuration changes
    serverConfigService.subscribe((newUrl) => {
      this.baseUrl = newUrl;
    });
  }

  setBaseUrl(url: string): void {
    this.baseUrl = url;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  setOnSessionExpired(callback: () => void): void {
    this.onSessionExpiredCallback = callback;
  }

  /** The stored access token, if signed in. */
  async getAccessToken(): Promise<string | null> {
    const session = await storageService.getAuthSession();
    if (session?.token) return session.token;
    return (await storageService.getItem('chat_auth_access_token')) || null;
  }

  /**
   * An access token that stays valid for at least `minValidityMs`: refreshes ahead of expiry so
   * requests, uploads and the WebSocket handshake do not have to fail with 401 first. If the
   * refresh cannot reach the server, the current token is returned and the server decides.
   */
  async getValidAccessToken(minValidityMs = TOKEN_REFRESH_LEEWAY_MS): Promise<string | null> {
    const token = await this.getAccessToken();
    if (!token || !isJwtExpiringSoon(token, minValidityMs)) {
      return token;
    }
    const refreshed = await this.rotateTokens();
    return refreshed ?? (await this.getAccessToken());
  }

  /**
   * Forces a token refresh (after a 401 / rejected socket handshake). Concurrent callers share
   * one refresh. Returns the new access token, or null if the session could not be refreshed.
   */
  refreshAccessToken(): Promise<string | null> {
    return this.rotateTokens();
  }

  /**
   * Exchanges the refresh token for a new access token AND a new refresh token. The server makes
   * refresh tokens single use, so the new refresh token must always replace the old one, and two
   * refreshes must never run at once (the second would replay a used token and end the session).
   */
  private async rotateTokens(): Promise<string | null> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      try {
        const session = await storageService.getAuthSession();
        if (!session?.refreshToken) {
          await this.expireSession();
          return null;
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), API_CONFIG.TIMEOUT_MS);
        let refreshResponse: Response;
        try {
          refreshResponse = await fetch(`${this.baseUrl}${AUTH_ENDPOINTS.JWT_REFRESH}`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({ refreshToken: session.refreshToken }),
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timeoutId);
        }

        if (refreshResponse.status === 401 || refreshResponse.status === 403) {
          // Refresh token expired, revoked, or reused: the session is over.
          await this.expireSession();
          return null;
        }
        if (!refreshResponse.ok) {
          // 5xx / proxy error while the server restarts: keep the session and try again later.
          return null;
        }

        const data = await refreshResponse.json();
        if (data?.accessToken && data?.refreshToken) {
          await storageService.updateTokens(data.accessToken, data.refreshToken);
          return data.accessToken as string;
        }
        return null;
      } catch {
        // Offline / timeout: keep the session; the next request will retry the refresh.
        return null;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  private async expireSession(): Promise<void> {
    await storageService.clearAuthSession();
    this.onSessionExpiredCallback?.();
  }

  /**
   * Revokes the refresh token on the server (logout). Best effort with a short timeout: logout
   * must never hang on a slow or unreachable server.
   */
  async revokeSession(refreshToken: string): Promise<void> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    try {
      await fetch(`${this.baseUrl}${AUTH_ENDPOINTS.JWT_LOGOUT}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
        signal: controller.signal,
      });
    } catch {
      // Offline: the refresh token still expires on its own.
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const {
      body,
      params,
      requiresAuth = true,
      timeoutMs = API_CONFIG.TIMEOUT_MS,
      headers: customHeaders,
      _retry = false,
      ...fetchOptions
    } = options;

    let url = `${this.baseUrl}${endpoint}`;

    if (params) {
      const searchParams = new URLSearchParams();
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          searchParams.append(key, String(value));
        }
      });
      const queryString = searchParams.toString();
      if (queryString) {
        url += (url.includes('?') ? '&' : '?') + queryString;
      }
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(customHeaders as Record<string, string>),
    };

    let sentToken: string | null = null;
    if (requiresAuth) {
      sentToken = await this.getValidAccessToken();
      if (sentToken) {
        headers.Authorization = `Bearer ${sentToken}`;
      }
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    // Debug builds log every request with its time on this phone and network (release builds: never).
    const startedAt = Date.now();
    const method = fetchOptions.method || 'GET';

    try {
      const response = await fetch(url, {
        ...fetchOptions,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      // Read the whole body before clearing the timeout: a connection that stalls or drops
      // mid-body must fail (timeout / network error), never look like a successful empty reply.
      const raw = await response.text();
      clearTimeout(timeoutId);
      if (__DEV__) {
        const tookMs = Date.now() - startedAt;
        const line = `[API ${tookMs} ms] ${response.status} ${method} ${endpoint}`;
        if (tookMs >= SLOW_REQUEST_MS) {
          console.warn(`${line} (slow)`);
        } else {
          console.log(line);
        }
      }

      let data: any = null;
      if (raw) {
        try {
          data = JSON.parse(raw);
        } catch {
          const contentType = (response.headers.get('content-type') || '').toLowerCase();
          const isTextReply = contentType.startsWith('text/plain');
          if (response.ok && !isTextReply) {
            // Truncated JSON, or an HTML page from a proxy / captive portal / tunnel: treating it
            // as "no data" made callers replace real data with an empty result.
            throw new ApiError(
              'The server sent an invalid response. Please try again.',
              response.status,
              'INVALID_RESPONSE'
            );
          }
          data = response.ok ? raw : null; // plain-text endpoints keep working
        }
      }

      if (!response.ok) {
        if (
          response.status === 401 &&
          requiresAuth &&
          sentToken &&
          !_retry &&
          endpoint !== AUTH_ENDPOINTS.JWT_REFRESH
        ) {
          // Another request may already have rotated the tokens while this one was in flight:
          // then just retry with the new token instead of spending the refresh token again.
          const current = await this.getAccessToken();
          const newToken = current && current !== sentToken ? current : await this.rotateTokens();
          if (newToken) {
            return this.request<T>(endpoint, {
              ...options,
              _retry: true,
            });
          }
        }

        // The backend's error handler answers {"error": "..."}; other endpoints use "message".
        const errorMsg =
          (typeof data?.message === 'string' && data.message) ||
          (typeof data?.error === 'string' && data.error) ||
          `Request failed with status ${response.status}`;
        const details = data && typeof data === 'object' ? (data as Record<string, unknown>) : undefined;
        throw new ApiError(errorMsg, response.status, data?.code, details);
      }

      return data as T;
    } catch (err: unknown) {
      clearTimeout(timeoutId);

      if (ApiError.isApiError(err)) {
        throw err;
      }

      if (__DEV__) {
        const failure = err instanceof Error && err.name === 'AbortError' ? 'timed out' : 'network error';
        console.warn(`[API ${Date.now() - startedAt} ms] ${failure} ${method} ${endpoint}`);
      }

      if (err instanceof Error && err.name === 'AbortError') {
        throw new ApiError(
          'Network request timed out. Please check your connection and try again.',
          408,
          'TIMEOUT'
        );
      }

      throw new ApiError(
        `Unable to connect to server at ${this.baseUrl}. Please check your connection.`,
        0,
        'NETWORK_ERROR'
      );
    }
  }

  get<T>(endpoint: string, options?: Omit<RequestOptions, 'method' | 'body'>): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  post<T>(endpoint: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'POST', body });
  }

  put<T>(endpoint: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'PUT', body });
  }

  delete<T>(endpoint: string, options?: Omit<RequestOptions, 'method'>): Promise<T> {
    return this.request<T>(endpoint, { ...options, method: 'DELETE' });
  }
}

export const apiClient = new ApiClient();
