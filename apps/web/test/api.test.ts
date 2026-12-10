import { afterEach, describe, expect, it, vi } from 'vitest'
import { NetworkError, apiFetch } from '@/lib/api'

describe('apiFetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('passes a timeout signal to fetch', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response('{}')
    })
    vi.stubGlobal('fetch', fetchMock)
    await apiFetch('/api/me')
    const init = (
      fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    )[1]
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('wraps a fetch rejection in a NetworkError and keeps the cause', async () => {
    const cause = new TypeError('Failed to fetch')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw cause
      })
    )
    const error = await apiFetch('/api/me').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(NetworkError)
    expect((error as NetworkError).cause).toBe(cause)
  })

  it('turns a timeout abort into a NetworkError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new DOMException('signal timed out', 'TimeoutError')
      })
    )
    const error = await apiFetch('/api/me').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(NetworkError)
  })
})
