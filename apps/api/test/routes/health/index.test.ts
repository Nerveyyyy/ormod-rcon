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
  app = await buildApi()
})

afterAll(async () => {
  await app.close()
})

describe('health', () => {
  it('returns ok and uptime without a session', async () => {
    const res = await app.inject('/api/health')
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ status: 'ok' })
    expect(typeof res.json().uptime).toBe('number')
    expect(res.json()).not.toHaveProperty('version')
  })
})
