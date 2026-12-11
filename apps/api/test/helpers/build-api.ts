import type { FastifyInstance, RouteOptions } from 'fastify'
import Fastify from 'fastify'
import fp from 'fastify-plugin'
import { expect, vi } from 'vitest'
import serviceApp from '../../src/app.js'
import { defaultOrigin } from './default-origin.js'
import { holder, withOrganization } from './fake-database.js'

export interface BuildOptions {
  db?: unknown
  // set false to send cookie writes with no Origin header
  defaultOrigin?: boolean
  // sees every route, the real ones included
  onRoute?: (route: RouteOptions) => void
  // registered after the real routes, before ready
  extra?: (app: FastifyInstance) => void
}

// Use for unit tests with fakes. Integration tests with real Postgres and Redis use startApp.
// The real app with no Postgres or Redis. Each test file mocks
// @ormod/database, @ormod/redis and createAuth in test/setup.ts, and the rate
// limit store goes through the fake redis.
export const buildApi = async (
  options: BuildOptions = {}
): Promise<FastifyInstance> => {
  Object.assign(process.env, {
    PUBLIC_URL: 'https://rcon.example.com',
    DATABASE_URL: 'postgres://fake:fake@localhost:5432/fake',
    REDIS_URL: 'redis://localhost:6379',
    BETTER_AUTH_SECRET: 'test-secret-at-least-32-characters-long',
    ORMOD_SECRET_KEY: Buffer.alloc(32, 1).toString('base64'),
  })
  holder.db = withOrganization(options.db as object | undefined)

  const app = Fastify()
  if (options.onRoute) app.addHook('onRoute', options.onRoute)
  await app.register(fp(serviceApp), { queues: false })
  options.extra?.(app)
  if (options.defaultOrigin !== false) {
    defaultOrigin(app, 'https://rcon.example.com')
  }
  await app.ready()
  // under-pressure judges its last sample, and the one taken during boot reads
  // as a saturated event loop until the next sample replaces it
  await vi.waitFor(
    () => {
      return expect(app.isUnderPressure()).toBe(false)
    },
    {
      timeout: 10_000,
    }
  )
  return app
}
