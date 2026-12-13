import createError from '@fastify/error'
import type { FastifyInstance } from 'fastify'
import type { RconErrorCode } from 'ormod-rcon'
import { RconError } from 'ormod-rcon'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { buildApi } from '../helpers/build-api.js'

vi.mock('@ormod/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ormod/auth')>()
  const { fakeAuth } = await import('../helpers/fake-auth.js')
  return {
    ...actual,
    createAuth: () => {
      return fakeAuth()
    },
    findMembership: async () => {
      return null
    },
  }
})

const UnderPressure = createError(
  'FST_ERR_UNDER_PRESSURE',
  'Server under pressure',
  503
)

let app: FastifyInstance

beforeAll(async () => {
  app = await buildApi({
    extra: (a) => {
      a.get('/api/boom', { config: { public: true } }, async () => {
        throw new Error('database password is hunter2')
      })
      a.get('/api/db-constraint', { config: { public: true } }, async () => {
        throw Object.assign(new Error('duplicate key'), { code: '23505' })
      })
      a.get(
        '/api/game/:code',
        { config: { public: true } },
        async (request) => {
          const { code } = request.params as { code: RconErrorCode }
          throw new RconError(code, `game said ${code}`)
        }
      )
      a.get('/api/pressure', { config: { public: true } }, async () => {
        throw new UnderPressure()
      })
      a.get(
        '/api/typed',
        {
          config: { public: true },
          schema: { querystring: z.object({ n: z.coerce.number() }) },
        },
        async () => {
          return { ok: true }
        }
      )
    },
  })
})

afterAll(async () => {
  await app.close()
})

describe('error responses', () => {
  it('answers an unknown path with the default 404 shape', async () => {
    const res = await app.inject('/api/nope')
    expect(res.statusCode).toBe(404)
    expect(res.json()).toMatchObject({ statusCode: 404, error: 'Not Found' })
  })

  it('hides the internals of a 500', async () => {
    const res = await app.inject('/api/boom')
    expect(res.statusCode).toBe(500)
    expect(res.json()).toEqual({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal Server Error',
    })
  })

  it('keeps the message and code of a 503', async () => {
    const res = await app.inject('/api/pressure')
    expect(res.statusCode).toBe(503)
    expect(res.json().code).toBe('FST_ERR_UNDER_PRESSURE')
    expect(res.json().message).not.toBe('Internal Server Error')
  })

  it.each(['PLAYER_NOT_ONLINE', 'PLAYER_NOT_FOUND'])(
    'answers the game code %s with a 409',
    async (code) => {
      const res = await app.inject(`/api/game/${code}`)
      expect(res.statusCode).toBe(409)
      expect(res.json().code).toBe('PLAYER_NOT_ONLINE')
    }
  )

  it.each(['INVALID_ARGS', 'SERVER_BUSY', 'TIMEOUT', 'NOT_CONNECTED'])(
    'answers the game code %s with a 502 and hides the game code',
    async (code) => {
      const res = await app.inject(`/api/game/${code}`)
      expect(res.statusCode).toBe(502)
      expect(res.json().code).toBe('GAME_COMMAND_FAILED')
      expect(res.body).not.toContain(code)
    }
  )

  it('keeps other database errors a 500', async () => {
    const res = await app.inject('/api/db-constraint')
    expect(res.statusCode).toBe(500)
    expect(res.json().code).toBeUndefined()
  })

  it('answers a validation failure with a 400 in the same shape', async () => {
    const res = await app.inject('/api/typed?n=abc')
    expect(res.statusCode).toBe(400)
    expect(res.json()).toMatchObject({
      statusCode: 400,
      code: 'FST_ERR_VALIDATION',
      error: 'Bad Request',
    })
  })
})
