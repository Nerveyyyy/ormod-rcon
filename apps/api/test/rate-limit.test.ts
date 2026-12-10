import type { FastifyInstance, FastifyRequest } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { mcpCaller } from '../src/lib/mcp-caller.js'
import { rateLimitOptions } from '../src/plugins/external/rate-limit.js'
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

const request = { ip: '10.0.0.1' } as unknown as FastifyRequest

describe('rateLimitOptions', () => {
  it('caps at 600 per minute and keys on the request ip', () => {
    const opts = rateLimitOptions()
    expect(opts.max).toBe(600)
    expect(opts.timeWindow).toBe('1 minute')
    expect(opts.keyGenerator(request)).toBe('10.0.0.1')
  })

  it('keys MCP tool calls on the user they act for', () => {
    const opts = rateLimitOptions()
    const key = mcpCaller.run({ user: { id: 'u1' } } as never, () => {
      return opts.keyGenerator(request)
    })
    expect(key).toBe('mcp:u1')
  })
})

describe('rate limit before the auth gate', () => {
  let app: FastifyInstance

  beforeAll(async () => {
    app = await buildApi({
      extra: (a) => {
        a.get(
          '/api/limited',
          { config: { rateLimit: { max: 1, timeWindow: '1 minute' } } },
          async () => ({ ok: true })
        )
        a.get('/api/global', async () => ({ ok: true }))
      },
    })
  })

  afterAll(async () => {
    await app.close()
  })

  it('rejects a flood on a route limit before any session lookup', async () => {
    const getSession = vi.spyOn(app.auth.api, 'getSession')
    const remoteAddress = '10.1.0.1'

    const first = await app.inject({ url: '/api/limited', remoteAddress })
    expect(first.statusCode).toBe(401)
    expect(getSession).toHaveBeenCalledTimes(1)

    const second = await app.inject({ url: '/api/limited', remoteAddress })
    expect(second.statusCode).toBe(429)
    expect(getSession).toHaveBeenCalledTimes(1)
  })

  it('rejects a flood on the global limit before any session lookup', async () => {
    const getSession = vi.spyOn(app.auth.api, 'getSession')
    const remoteAddress = '10.1.0.2'
    const { max } = rateLimitOptions()
    getSession.mockClear()

    for (let i = 0; i < max; i++) {
      const res = await app.inject({ url: '/api/global', remoteAddress })
      expect(res.statusCode).toBe(401)
    }
    expect(getSession).toHaveBeenCalledTimes(max)

    const over = await app.inject({ url: '/api/global', remoteAddress })
    expect(over.statusCode).toBe(429)
    expect(getSession).toHaveBeenCalledTimes(max)
  })
})
