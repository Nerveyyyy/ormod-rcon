import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api, apiFetch, NetworkError } from '@/lib/api'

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

  it('waits longer when the caller asks for it', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        return new Response('{}')
      })
    )
    await apiFetch('/api/maps', { method: 'PUT' }, 120_000)
    expect(timeout).toHaveBeenCalledWith(120_000)
    timeout.mockRestore()
  })

  it('moves the retry header of a 429 into the body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        return Response.json(
          { message: 'slow' },
          { status: 429, headers: { 'x-retry-after': '12' } }
        )
      })
    )
    const res = await apiFetch('/api/auth/sign-in/email')
    expect(res.status).toBe(429)
    expect(await res.json()).toEqual({ message: 'slow', retryAfter: 12 })
  })

  it('wraps a fetch rejection in a NetworkError and keeps the cause', async () => {
    const cause = new TypeError('Failed to fetch')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw cause
      })
    )
    const error = await apiFetch('/api/me').catch((e: unknown) => {
      return e
    })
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
    const error = await apiFetch('/api/me').catch((e: unknown) => {
      return e
    })
    expect(error).toBeInstanceOf(NetworkError)
  })
})

describe('api', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const stubFetch = (response: Response) => {
    const fetchMock = vi.fn(async () => {
      return response
    })
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  const call = (
    fetchMock: ReturnType<typeof stubFetch>
  ): [string, RequestInit] => {
    return fetchMock.mock.calls[0] as unknown as [string, RequestInit]
  }

  it('skips undefined query values', async () => {
    const fetchMock = stubFetch(Response.json({}))
    await api('/api/servers', {
      query: { sort: 'name', q: undefined, secure: false, limit: 0 },
    })
    expect(call(fetchMock)[0]).toBe(
      '/api/servers?sort=name&secure=false&limit=0'
    )
  })

  it('repeats the key for an array value', async () => {
    const fetchMock = stubFetch(Response.json({}))
    await api('/api/players', { query: { flag: ['vpn', 'watched'] } })
    expect(call(fetchMock)[0]).toBe('/api/players?flag=vpn&flag=watched')
  })

  it('sends no query string or content type without them', async () => {
    const fetchMock = stubFetch(Response.json({}))
    await api('/api/servers')
    const [url, init] = call(fetchMock)
    expect(url).toBe('/api/servers')
    expect(init.headers).toBeUndefined()
    expect(init.body).toBeUndefined()
  })

  it('sends a JSON body with a content type', async () => {
    const fetchMock = stubFetch(Response.json({ id: '1' }))
    const result = await api('/api/servers', {
      method: 'POST',
      body: { name: 'a' },
    })
    const [, init] = call(fetchMock)
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({ 'content-type': 'application/json' })
    expect(init.body).toBe('{"name":"a"}')
    expect(result).toEqual({ id: '1' })
  })

  it('returns undefined for a 204', async () => {
    stubFetch(new Response(null, { status: 204 }))
    expect(await api('/api/servers/1', { method: 'DELETE' })).toBeUndefined()
  })

  it('turns an error body into an ApiError', async () => {
    stubFetch(
      Response.json(
        { message: 'taken', code: 'SERVER_EXISTS' },
        { status: 409 }
      )
    )
    const error = await api('/api/servers').catch((e: unknown) => {
      return e
    })
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      statusCode: 409,
      message: 'taken',
      code: 'SERVER_EXISTS',
    })
  })

  it('falls back to a generic ApiError when the error body is not JSON', async () => {
    stubFetch(new Response('boom', { status: 502 }))
    const error = await api('/api/servers').catch((e: unknown) => {
      return e
    })
    expect(error).toMatchObject({
      statusCode: 502,
      message: 'Request failed',
      code: undefined,
    })
  })
})
