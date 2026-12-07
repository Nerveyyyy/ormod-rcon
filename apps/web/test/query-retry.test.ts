import { describe, it, expect } from 'vitest'
import { ApiError } from '@/lib/api'
import { shouldRetry } from '@/lib/query-retry'

describe('shouldRetry', () => {
  it('retries an ApiError 500 once, not twice', () => {
    const error = new ApiError(500, 'boom')
    expect(shouldRetry(0, error)).toBe(true)
    expect(shouldRetry(1, error)).toBe(false)
  })

  it('never retries an ApiError 4xx', () => {
    expect(shouldRetry(0, new ApiError(400, 'bad'))).toBe(false)
    expect(shouldRetry(0, new ApiError(404, 'missing'))).toBe(false)
  })

  it('retries other errors once', () => {
    expect(shouldRetry(0, new Error('network'))).toBe(true)
    expect(shouldRetry(1, new Error('network'))).toBe(false)
  })
})
