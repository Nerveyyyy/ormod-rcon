import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { buildApi } from '../../helpers/build-api.js'

vi.mock('@ormod/database', async (importOriginal) => {
  const { fakeDatabase } = await import('../../helpers/fake-database.js')
  return fakeDatabase(await importOriginal())
})
vi.mock('@ormod/redis', () => import('../../helpers/fake-redis.js'))

vi.mock('@ormod/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ormod/auth')>()
  const { fakeAuth } = await import('../../helpers/fake-auth.js')
  return { ...actual, createAuth: () => fakeAuth() }
})

let app: FastifyInstance

beforeAll(async () => {
  app = await buildApi({ db: { $client: async () => [] } })
})

afterAll(async () => {
  await app.close()
})

describe('ready', () => {
  it('adds the server stats in development only', async () => {
    const dev = await app.inject('/api/ready')
    expect(dev.json()).toHaveProperty('server')

    vi.stubEnv('NODE_ENV', 'production')
    const prod = await app.inject('/api/ready')
    vi.unstubAllEnvs()
    expect(prod.statusCode).toBe(200)
    expect(prod.json()).toEqual({
      status: 'ready',
      database: true,
      redis: true,
    })
  })
})
