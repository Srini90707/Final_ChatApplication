import { describe, it, expect } from 'vitest'
import { parseApiError, AppError } from './error-handler'
import { AxiosError, AxiosHeaders } from 'axios'

describe('error-handler', () => {
  it('handles standard Error instances', () => {
    const error = new Error('Network failure')
    expect(parseApiError(error)).toBe('Network failure')
  })

  it('handles custom AppError instances', () => {
    const appError = new AppError('Resource already exists', 409)
    expect(appError.status).toBe(409)
    expect(appError.name).toBe('AppError')
    expect(parseApiError(appError)).toBe('Resource already exists')
  })

  it('handles AxiosError with response message', () => {
    const axiosError = new AxiosError(
      'Request failed with status code 400',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        data: { message: 'Invalid payload provided' },
        status: 400,
        statusText: 'Bad Request',
        headers: {},
        config: { headers: new AxiosHeaders() },
      }
    )
    expect(parseApiError(axiosError)).toBe('Invalid payload provided')
  })

  it('handles AxiosError with 401 status', () => {
    const axiosError = new AxiosError(
      'Unauthorized',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        data: {},
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config: { headers: new AxiosHeaders() },
      }
    )
    expect(parseApiError(axiosError)).toBe('Unauthorized. Please sign in again.')
  })

  it('handles AxiosError with 500 status', () => {
    const axiosError = new AxiosError(
      'Server error',
      'ERR_BAD_RESPONSE',
      undefined,
      undefined,
      {
        data: {},
        status: 500,
        statusText: 'Internal Server Error',
        headers: {},
        config: { headers: new AxiosHeaders() },
      }
    )
    expect(parseApiError(axiosError)).toBe('Internal server error. Please try again later.')
  })

  it('handles unknown error types safely', () => {
    expect(parseApiError(12345)).toBe('An unexpected error occurred. Please try again.')
    expect(parseApiError(null)).toBe('An unexpected error occurred. Please try again.')
  })
})
