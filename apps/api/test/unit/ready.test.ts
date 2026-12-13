import type { FastifyInstance } from 'fastify'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildApi } from '../helpers/build-api.js'

let app: FastifyInstance

const build = async (nodeEnv: string): Promise<FastifyInstance> => {
  vi.stubEnv('NODE_ENV', nodeEnv)
  return buildApi({
    db: {
      $client: async () => {
        return []
      },
    },
  })
}

afterEach(async () => {
  vi.unstubAllEnvs()
  await app.close()
})

describe('GET /api/ready', () => {
  it('adds the server stats in development', async () => {
    app = await build('development')
    const res = await app.inject('/api/ready')
    expect(res.json()).toHaveProperty('server')
  }, 20_000)

  it('leaves the server stats out in production', async () => {
    app = await build('production')
    const res = await app.inject('/api/ready')
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({
      status: 'ready',
      database: true,
      redis: true,
    })
  })
})
