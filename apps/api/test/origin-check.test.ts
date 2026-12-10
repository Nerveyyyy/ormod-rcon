import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { buildApi } from './helpers/build-api.js'

vi.mock('@ormod/database', async (importOriginal) => {
  const { fakeDatabase } = await import('./helpers/fake-database.js')
  return fakeDatabase(await importOriginal())
})
vi.mock('@ormod/redis', () => import('./helpers/fake-redis.js'))

vi.mock('@ormod/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ormod/auth')>()
  const { fakeAuth } = await import('./helpers/fake-auth.js')
  return { ...actual, createAuth: () => fakeAuth() }
})

const ORIGIN = 'https://rcon.example.com'

let app: FastifyInstance

beforeAll(async () => {
  app = await buildApi({
    defaultOrigin: false,
    extra: (a) => {
      a.post('/api/write', { config: { public: true } }, async () => {
        return { ok: true }
      })
      a.delete('/api/write', { config: { public: true } }, async () => {
        return { ok: true }
      })
    },
  })
})

afterAll(async () => {
  await app.close()
})

const write = (
  headers: Record<string, string>,
  method: 'POST' | 'DELETE' = 'POST'
) => {
  return app.inject({ method, url: '/api/write', headers })
}

describe('cross-site writes', () => {
  it('rejects a cookie write from another origin', async () => {
    for (const method of ['POST', 'DELETE'] as const) {
      const res = await write(
        { cookie: 'someone', origin: 'https://evil.example.com' },
        method
      )
      expect(res.statusCode).toBe(403)
      expect(res.json().code).toBe('ORIGIN_NOT_ALLOWED')
    }
  })

  it('rejects a cookie write with no origin signal', async () => {
    const res = await write({ cookie: 'someone' })
    expect(res.statusCode).toBe(403)
    expect(res.json().code).toBe('ORIGIN_NOT_ALLOWED')
  })

  it('rejects a cross-site fetch without an origin', async () => {
    const res = await write({
      cookie: 'someone',
      'sec-fetch-site': 'same-site',
    })
    expect(res.statusCode).toBe(403)
  })

  it('rejects a lookalike origin on the same host', async () => {
    const res = await write({ cookie: 'someone', origin: `${ORIGIN}.evil.io` })
    expect(res.statusCode).toBe(403)
  })

  it('passes the dashboard origin', async () => {
    expect(
      (await write({ cookie: 'someone', origin: ORIGIN })).statusCode
    ).toBe(200)
  })

  it('passes a same-origin fetch that carries no origin', async () => {
    const res = await write({
      cookie: 'someone',
      'sec-fetch-site': 'same-origin',
    })
    expect(res.statusCode).toBe(200)
  })

  it('leaves requests without a cookie alone', async () => {
    expect((await write({})).statusCode).toBe(200)
    expect(
      (await write({ origin: 'https://evil.example.com' })).statusCode
    ).toBe(200)
  })

  it('does not check reads', async () => {
    const res = await app.inject({
      url: '/api/health',
      headers: { cookie: 'someone', origin: 'https://evil.example.com' },
    })
    expect(res.statusCode).toBe(200)
  })

  it('covers unknown routes too', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/nothing-here',
      headers: { cookie: 'someone', origin: 'https://evil.example.com' },
    })
    expect(res.statusCode).toBe(403)
  })
})
