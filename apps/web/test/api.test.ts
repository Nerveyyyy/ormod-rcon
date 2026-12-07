import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, NetworkError, request } from '@/lib/api'

const json = (body: unknown, status = 200): Response => {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('request', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sends credentials and a json body, and returns the json', async () => {
    const fetchMock = vi.fn(async () => {
      return json({ invites: [] })
    })
    vi.stubGlobal('fetch', fetchMock)

    expect(await request('POST', '/api/invites', { role: 'member' })).toEqual({
      invites: [],
    })

    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ]
    expect(url).toBe('/api/invites')
    expect(init).toMatchObject({
      method: 'POST',
      credentials: 'include',
      body: '{"role":"member"}',
      headers: { 'content-type': 'application/json' },
    })
  })

  it('returns undefined for a 204', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 204 }))
    )
    expect(await request('DELETE', '/api/invites/i1')).toBeUndefined()
  })

  it('throws an ApiError with the status, code and message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        return json(
          {
            statusCode: 403,
            code: 'PASSWORD_CHANGE_REQUIRED',
            error: 'Forbidden',
            message: 'change your password to continue',
          },
          403
        )
      })
    )

    const error = await request('GET', '/api/me').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      statusCode: 403,
      code: 'PASSWORD_CHANGE_REQUIRED',
      message: 'change your password to continue',
    })
  })

  it('throws an ApiError without a code when the body is not json', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('bad gateway', { status: 502 }))
    )
    const error = await request('GET', '/api/me').catch((e: unknown) => e)
    expect(error).toMatchObject({ statusCode: 502, code: undefined })
  })

  it('passes a timeout signal to fetch', async () => {
    const fetchMock = vi.fn(async () => {
      return json({})
    })
    vi.stubGlobal('fetch', fetchMock)
    await request('GET', '/api/me')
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
    const error = await request('GET', '/api/me').catch((e: unknown) => e)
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
    const error = await request('GET', '/api/me').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(NetworkError)
  })
})
