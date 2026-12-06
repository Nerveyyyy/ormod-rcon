import { randomBytes } from 'node:crypto'
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import type { StartedRedisContainer } from '@testcontainers/redis'
import type { FastifyInstance } from 'fastify'
import { uuidv7 } from 'uuidv7'
import { expect, vi } from 'vitest'
import { member, organization } from '@ormod/database'
import { defaultOrigin } from './default-origin.js'

export const TEST_SECRET = 'test-secret-at-least-32-characters-long'

export interface Containers {
  pg: StartedPostgreSqlContainer
  redis: StartedRedisContainer
  databaseUrl: string
  redisUrl: string
  stop: () => Promise<void>
}

// Imported lazily: these files are skipped without RUN_DB_TESTS, and the
// testcontainers packages should not load for them.
export const startContainers = async (): Promise<Containers> => {
  const { PostgreSqlContainer } = await import('@testcontainers/postgresql')
  const { RedisContainer } = await import('@testcontainers/redis')
  const { runMigrations } = await import('@ormod/database')

  let pg: StartedPostgreSqlContainer | undefined
  let redis: StartedRedisContainer | undefined
  const stop = async () => {
    await pg?.stop()
    await redis?.stop()
  }
  try {
    pg = await new PostgreSqlContainer('postgres:19-alpine').start()
    redis = await new RedisContainer('redis:8-alpine').start()
    await runMigrations(pg.getConnectionUri())
  } catch (error) {
    await stop()
    throw error
  }
  return {
    pg,
    redis,
    databaseUrl: pg.getConnectionUri(),
    redisUrl: redis.getConnectionUrl(),
    stop,
  }
}

// pnpm test:integration loads the developer's .env, whose optional keys would
// change what the tests boot
const OPTIONAL_KEYS = ['TRUSTED_PROXIES', 'CLIENT_IP_HEADER', 'MCP_ENABLED']

export const setAppEnv = (overrides: Record<string, string> = {}): void => {
  for (const key of OPTIONAL_KEYS) {
    delete process.env[key]
  }
  Object.assign(process.env, {
    BETTER_AUTH_SECRET: TEST_SECRET,
    PUBLIC_URL: 'http://localhost:3000',
    ORMOD_SECRET_KEY: randomBytes(32).toString('base64'),
    ...overrides,
  })
}

// under-pressure judges its last sample, and the one taken during boot reads
// as a saturated event loop until the next sample replaces it
export const bootApp = async (): Promise<FastifyInstance> => {
  const { buildApp } = await import('../../src/app.js')
  const app = await buildApp()
  defaultOrigin(app, new URL(app.config.PUBLIC_URL).origin)
  try {
    await app.ready()
    await vi.waitFor(() => expect(app.isUnderPressure()).toBe(false), {
      timeout: 10_000,
    })
  } catch (error) {
    await app.close()
    throw error
  }
  return app
}

export const startApp = async (
  overrides: Record<string, string> = {}
): Promise<{ app: FastifyInstance; containers: Containers }> => {
  const containers = await startContainers()
  try {
    setAppEnv({
      DATABASE_URL: containers.databaseUrl,
      REDIS_URL: containers.redisUrl,
      ...overrides,
    })
    const app = await bootApp()
    return { app, containers }
  } catch (error) {
    await containers.stop()
    throw error
  }
}

export const cookieOf = (setCookie: string | string[] | undefined): string => {
  const all = Array.isArray(setCookie) ? setCookie : [setCookie ?? '']
  return all.map((c) => c.split(';')[0]).join('; ')
}

export const signIn = async (
  app: FastifyInstance,
  email: string,
  password: string
) => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/sign-in/email',
    payload: { email, password },
  })
  return { res, cookie: cookieOf(res.headers['set-cookie']) }
}

export interface NewAccount {
  email: string
  password: string
  role?: string
  mustChangePassword?: boolean
  name?: string
}

export const createAccount = async (
  app: FastifyInstance,
  {
    email,
    password,
    role = 'owner',
    mustChangePassword = false,
    name = email,
  }: NewAccount
): Promise<string> => {
  const ctx = await app.auth.$context
  let [org] = await app.db.select({ id: organization.id }).from(organization)
  if (!org) {
    ;[org] = await app.db
      .insert(organization)
      .values({
        id: uuidv7(),
        name: 'Ormod',
        slug: 'ormod',
        createdAt: new Date(),
      })
      .returning({ id: organization.id })
  }
  const created = await ctx.internalAdapter.createUser(
    { name, email },
    { method: 'admin' }
  )
  await ctx.internalAdapter.linkAccount({
    accountId: created.id,
    providerId: 'credential',
    password: await ctx.password.hash(password),
    userId: created.id,
  })
  if (mustChangePassword) {
    await ctx.internalAdapter.updateUser(created.id, {
      mustChangePassword: true,
    })
  }
  await app.db.insert(member).values({
    id: uuidv7(),
    organizationId: org?.id ?? '',
    userId: created.id,
    role,
    createdAt: new Date(),
  })
  // hashing blocks the event loop, and under-pressure sheds the next request
  await vi.waitFor(() => expect(app.isUnderPressure()).toBe(false), {
    timeout: 10_000,
  })
  return created.id
}
