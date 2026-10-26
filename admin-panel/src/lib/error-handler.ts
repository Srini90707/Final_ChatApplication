import axios, { AxiosError } from 'axios'
import { ApiError } from '@/types'

/**
 * Parses any unknown error into a user-friendly error string.
 */
export function parseApiError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<ApiError>
    const apiErr = axiosErr.response?.data
    if (apiErr?.message) return apiErr.message
    if (axiosErr.response?.status === 401) return 'Unauthorized. Please sign in again.'
    if (axiosErr.response?.status === 403) return 'You do not have permission to perform this action.'
    if (axiosErr.response?.status === 404) return 'Requested resource was not found.'
    if (axiosErr.response?.status && axiosErr.response.status >= 500) {
      return 'Internal server error. Please try again later.'
    }
    if (error.message) return error.message
  }
  if (error instanceof Error) {
    return error.message
  }
  return 'An unexpected error occurred. Please try again.'
}

export class AppError extends Error {
  public status: number
  constructor(message: string, status = 400) {
    super(message)
    this.name = 'AppError'
    this.status = status
  }
}
