import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApi } from '../helpers/build-api.js'

let app: FastifyInstance

beforeAll(async () => {
  app = await buildApi()
})

afterAll(async () => {
  await app.close()
})

describe('GET /api/health', () => {
  it('returns ok and uptime without a session', async () => {
    const res = await app.inject('/api/health')
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ status: 'ok' })
    expect(typeof res.json().uptime).toBe('number')
    expect(res.json()).not.toHaveProperty('version')
  })
})
