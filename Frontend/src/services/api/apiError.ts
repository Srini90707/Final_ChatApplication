/**
 * Centralized API Error class with HTTP status code and error categorization
 */
export class ApiError extends Error {
  constructor(
    public readonly message: string,
    public readonly statusCode?: number,
    public readonly code?: string,
    /** Extra fields of the server's error body, e.g. retryAfterSeconds or attemptsRemaining. */
    public readonly details?: Readonly<Record<string, unknown>>
  ) {
    super(message);
    this.name = 'ApiError';
    Object.setPrototypeOf(this, ApiError.prototype);
  }

  /** A numeric field of the error body (e.g. retryAfterSeconds), if the server sent one. */
  numberDetail(key: string): number | undefined {
    const value = this.details?.[key];
    return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
  }

  static isApiError(err: unknown): err is ApiError {
    return err instanceof ApiError;
  }
}
