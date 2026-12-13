import { eq, member, organization, user } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  bootApp,
  setAppEnv,
  signIn,
  startContainers,
} from '../helpers/integration.js'

const BODY = {
  communityName: 'Night Shift',
  name: 'Ada',
  email: 'Ada@Example.com',
  password: 'correct-horse-battery',
}

const bootEmpty = async (): Promise<FastifyInstance> => {
  const containers = await startContainers()
  setAppEnv({
    DATABASE_URL: containers.databaseUrl,
    REDIS_URL: containers.redisUrl,
  })
  // the template carries a seeded organization, which closes setup
  const { createDatabase } = await import('@ormod/database')
  const { db, pg } = await createDatabase({
    connectionString: containers.databaseUrl,
    max: 1,
  })
  await db.delete(organization)
  await pg.end()
  return bootApp()
}

const getSession = (app: FastifyInstance) => {
  return app.inject({ url: '/api/auth/get-session' })
}

const postSetup = (app: FastifyInstance, payload: object = BODY) => {
  return app.inject({ method: 'POST', url: '/api/setup', payload })
}

describe('first-boot setup', () => {
  let app: FastifyInstance | undefined

  afterEach(async () => {
    vi.restoreAllMocks()
    await app?.close()
    app = undefined
  })

  it('asks for setup, creates the owner once, then closes', async () => {
    app = await bootEmpty()

    const before = await getSession(app)
    expect(before.statusCode).toBe(403)
    expect(before.json().code).toBe('SETUP_REQUIRED')

    const bad = await postSetup(app, { ...BODY, password: 'short' })
    expect(bad.statusCode).toBe(400)

    const nul = await postSetup(app, { ...BODY, name: 'a\0b' })
    expect(nul.statusCode).toBe(400)

    const created = await postSetup(app)
    expect(created.statusCode).toBe(204)
    expect(created.headers['set-cookie']).toBeUndefined()

    const { res } = await signIn(app, 'ada@example.com', BODY.password)
    expect(res.statusCode).toBe(200)

    const [row] = await app.db
      .select({ role: member.role, community: organization.name })
      .from(member)
      .innerJoin(organization, eq(organization.id, member.organizationId))
      .innerJoin(user, eq(user.id, member.userId))
      .where(eq(user.email, 'ada@example.com'))
    expect(row).toEqual({ role: 'owner', community: 'Night Shift' })

    expect((await postSetup(app)).statusCode).toBe(404)
    expect((await getSession(app)).json()).toBeNull()
  }, 180_000)

  it('creates one owner when two setups race', async () => {
    app = await bootEmpty()
    const results = await Promise.all([postSetup(app), postSetup(app)])
    expect(
      results.filter((res) => {
        return res.statusCode === 204
      })
    ).toHaveLength(1)

    const members = await app.db.select({ role: member.role }).from(member)
    expect(members).toEqual([{ role: 'owner' }])
    expect(await app.db.select().from(organization)).toHaveLength(1)
  }, 180_000)

  it('closes when another replica creates the organization', async () => {
    app = await bootEmpty()
    expect((await getSession(app)).statusCode).toBe(403)

    await app.db.insert(organization).values({
      id: 'org-from-replica',
      name: 'Night Shift',
      slug: 'community',
      createdAt: new Date(),
    })

    expect((await getSession(app)).statusCode).toBe(200)
    expect((await postSetup(app)).statusCode).toBe(404)
    expect(await app.db.select().from(member)).toEqual([])
  }, 180_000)

  it('answers 404 when another replica wins the insert race', async () => {
    app = await bootEmpty()
    await app.db.insert(organization).values({
      id: 'org-from-replica',
      name: 'Night Shift',
      slug: 'community',
      createdAt: new Date(),
    })
    // the other replica commits between this one's check and its insert
    vi.spyOn(app.db, 'select').mockImplementationOnce((() => {
      return {
        from: () => {
          return {
            limit: async () => {
              return []
            },
          }
        },
      }
    }) as never)

    expect((await postSetup(app)).statusCode).toBe(404)
    expect(await app.db.select().from(member)).toEqual([])
  }, 180_000)

  it('answers SETUP_EXPIRED and 404 after 30 minutes', async () => {
    const realSetTimeout = globalThis.setTimeout
    let expire = (): void => {}
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((
      fn: () => void,
      delay?: number
    ) => {
      if (delay === 1_800_000) {
        expire = fn
        return realSetTimeout(() => {}, 0)
      }
      return realSetTimeout(fn, delay)
    }) as typeof setTimeout)
    app = await bootEmpty()
    expire()

    const res = await getSession(app)
    expect(res.statusCode).toBe(403)
    expect(res.json().code).toBe('SETUP_EXPIRED')
    expect((await postSetup(app)).statusCode).toBe(404)
  }, 180_000)

  it('stays out of the way when an organization exists', async () => {
    const containers = await startContainers()
    setAppEnv({
      DATABASE_URL: containers.databaseUrl,
      REDIS_URL: containers.redisUrl,
    })
    app = await bootApp()

    const res = await getSession(app)
    expect(res.statusCode).toBe(200)
    expect((await postSetup(app)).statusCode).toBe(404)
  }, 180_000)
})
