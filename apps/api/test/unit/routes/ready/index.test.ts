import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { buildApi } from '../../../helpers/build-api.js'

let app: FastifyInstance

beforeAll(async () => {
  app = await buildApi({
    db: {
      $client: async () => {
        return []
      },
    },
  })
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
