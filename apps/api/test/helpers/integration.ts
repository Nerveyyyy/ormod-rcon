import { createHmac, randomBytes, randomUUIDv7 } from 'node:crypto'
import type { ServerGrant } from '@ormod/auth'
import {
  createDatabase,
  eq,
  gameAudit,
  member,
  organization,
  server,
  serverAccess,
  twoFactor,
  user,
} from '@ormod/database'
import { createRedisClient } from '@ormod/redis'
import { symmetricEncrypt } from 'better-auth/crypto'
import type { FastifyInstance, HTTPMethods } from 'fastify'
import Fastify from 'fastify'
import fp from 'fastify-plugin'
import { expect, inject, vi } from 'vitest'
import type { ServiceAppOptions } from '../../src/app.js'
import { TEMPLATE_DATABASE } from '../global-setup.js'
import { defaultOrigin } from './default-origin.js'
import type { StubRcon } from './stub-rcon.js'

const TEST_SECRET = 'test-secret-at-least-32-characters-long'

export const TEST_PASSWORD = 'test-password-123'

export interface Containers {
  databaseUrl: string
  redisUrl: string
}

const databaseUrlFor = (name: string): string => {
  const url = new URL(inject('databaseUrl'))
  url.pathname = `/${name}`
  return url.toString()
}

// A new database on the shared postgres, cloned from the migrated template
// unless another template is named. Returns its url.
export const createTestDatabase = async (
  template = TEMPLATE_DATABASE
): Promise<string> => {
  const name = `ormod_${randomBytes(6).toString('hex')}`
  const { pg } = await createDatabase({
    connectionString: databaseUrlFor('postgres'),
    max: 1,
  })
  try {
    await pg.unsafe(`create database ${name} template ${template}`)
  } finally {
    await pg.end()
  }
  return databaseUrlFor(name)
}

// The containers belong to the global setup and outlive the file.
export const startContainers = async (): Promise<Containers> => {
  const redisUrl = inject('redisUrl')
  const redis = createRedisClient(redisUrl)
  try {
    await redis.client.flushall()
  } finally {
    await redis.close()
  }
  return {
    databaseUrl: await createTestDatabase(),
    redisUrl,
  }
}

export const setAppEnv = (overrides: Record<string, string> = {}): void => {
  Object.assign(process.env, {
    LOG_LEVEL: process.env.LOG_LEVEL ?? 'silent',
    BETTER_AUTH_SECRET: TEST_SECRET,
    PUBLIC_URL: 'http://localhost:3000',
    ORMOD_SECRET_KEY: randomBytes(32).toString('base64'),
    ...overrides,
  })
}

// under-pressure judges its last sample, and the one taken during boot reads
// as a saturated event loop until the next sample replaces it
export const bootApp = async (
  options: ServiceAppOptions = {}
): Promise<FastifyInstance> => {
  const { default: serviceApp, serverOptions } = await import(
    '../../src/app.js'
  )
  const app = Fastify(serverOptions())
  app.register(fp(serviceApp), options)
  try {
    await app.ready()
    defaultOrigin(app, new URL(app.config.PUBLIC_URL).origin)
    await vi.waitFor(
      () => {
        return expect(app.isUnderPressure()).toBe(false)
      },
      {
        timeout: 10_000,
      }
    )
  } catch (err) {
    await app.close()
    throw err
  }
  return app
}

// Use for integration tests with real Postgres and Redis. Unit tests with fakes use buildApi.
export const startApp = async (
  overrides: Record<string, string> = {},
  options: ServiceAppOptions = {}
): Promise<{ app: FastifyInstance; containers: Containers }> => {
  const containers = await startContainers()
  setAppEnv({
    DATABASE_URL: containers.databaseUrl,
    REDIS_URL: containers.redisUrl,
    ...overrides,
  })
  return { app: await bootApp(options), containers }
}

export const cookieOf = (setCookie: string | string[] | undefined): string => {
  const all = Array.isArray(setCookie) ? setCookie : [setCookie ?? '']
  return all
    .map((c) => {
      return c.split(';')[0]
    })
    .join('; ')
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

export const asUser = async (
  app: FastifyInstance,
  role: string,
  name?: string
): Promise<string> => {
  const email = `${role}@example.com`
  await createAccount(app, { email, password: TEST_PASSWORD, role, name })
  const { res, cookie } = await signIn(app, email, TEST_PASSWORD)
  expect(res.statusCode).toBe(200)
  return cookie
}

// gives the user's membership these server roles
const grant = async (
  app: FastifyInstance,
  userId: string,
  grants: ServerGrant[]
): Promise<void> => {
  const [row] = await app.db
    .select({ id: member.id })
    .from(member)
    .where(eq(member.userId, userId))
  await app.db.insert(serverAccess).values(
    grants.map((entry) => {
      return { memberId: row!.id, ...entry }
    })
  )
}

// a signed-in member with these server roles, none by default
export const asMember = async (
  app: FastifyInstance,
  name: string,
  grants: ServerGrant[] = []
): Promise<string> => {
  const email = `${name}@example.com`
  const userId = await createAccount(app, {
    email,
    password: TEST_PASSWORD,
    role: 'member',
    name,
  })
  if (grants.length > 0) await grant(app, userId, grants)
  const { res, cookie } = await signIn(app, email, TEST_PASSWORD)
  expect(res.statusCode).toBe(200)
  return cookie
}

export const call = (
  app: FastifyInstance,
  cookie: string,
  method: HTTPMethods,
  url: string,
  payload?: object
) => {
  return app.inject({ method, url, headers: { cookie }, payload })
}

export const insertServer = async (
  app: FastifyInstance,
  organizationId: string,
  name = 'Test server'
): Promise<string> => {
  const id = randomUUIDv7()
  await app.db.insert(server).values({
    id,
    organizationId,
    name,
    host: `${id}.example.com`,
    port: 27_015,
    password: app.encrypter.encrypt('secret', id),
    enabled: false,
  })
  return id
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
        id: randomUUIDv7(),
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
    id: randomUUIDv7(),
    organizationId: org?.id ?? '',
    userId: created.id,
    role,
    createdAt: new Date(),
  })
  // hashing blocks the event loop, and under-pressure sheds the next request
  await vi.waitFor(
    () => {
      return expect(app.isUnderPressure()).toBe(false)
    },
    {
      timeout: 10_000,
    }
  )
  return created.id
}

export const totpCode = (secret: string): string => {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const hash = createHmac('sha1', secret).update(counter).digest()
  const offset = (hash.at(-1) ?? 0) & 15
  const code = (hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000
  return String(code).padStart(6, '0')
}

export const enableTotp = async (
  app: FastifyInstance,
  userId: string,
  secret: string,
  backupCodes: string[] = []
): Promise<void> => {
  const key = (await app.auth.$context).secretConfig as Parameters<
    typeof symmetricEncrypt
  >[0]['key']
  await app.db.insert(twoFactor).values({
    id: randomBytes(8).toString('hex'),
    userId,
    secret: await symmetricEncrypt({ key, data: secret }),
    backupCodes: await symmetricEncrypt({
      key,
      data: JSON.stringify(backupCodes),
    }),
    verified: true,
  })
  await app.db
    .update(user)
    .set({ twoFactorEnabled: true })
    .where(eq(user.id, userId))
}

// A connection's on-ready work runs on the server's write chain after the
// status flips to online, and game events queue behind it. Once the marker
// event is stored, that work has sent its commands.
export const settle = async (
  app: FastifyInstance,
  stub: StubRcon
): Promise<void> => {
  const eventId = randomUUIDv7()
  stub.gameEvent(
    { name: 'player.kick', steamId: '76561198000009999', reason: 'marker' },
    eventId
  )
  await vi.waitFor(async () => {
    const rows = await app.db
      .select()
      .from(gameAudit)
      .where(eq(gameAudit.eventId, eventId))
    expect(rows).toHaveLength(1)
  })
}
