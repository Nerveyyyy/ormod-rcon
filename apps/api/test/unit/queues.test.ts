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

describe('queues plugin', () => {
  it('opens no queue connection in the unit app', () => {
    expect(app.queues).toBeUndefined()
  })
})
