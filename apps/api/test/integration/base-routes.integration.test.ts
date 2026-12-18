import { randomUUIDv7 } from 'node:crypto'
import { base, baseAuth, organization, player } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  asMember,
  asUser,
  call,
  insertServer,
  startApp,
} from '../helpers/integration.js'

const ALEX = '76561198000000001'
const BO = '76561198000000002'
const MINUTE = 60_000

interface PlayerBase {
  id: string
  serverId: string
  auths: { steamId: string; name: string | null; removedAt: string | null }[]
}

describe('base routes', () => {
  let app: FastifyInstance
  let owner = ''
  let organizationId = ''
  let serverA = ''
  let serverB = ''
  let alexOld = ''
  let alexNew = ''
  let boOnly = ''
  let alexB = ''

  const insertBase = async (
    serverId: string,
    gameBaseId: number,
    minutesAgo: number
  ): Promise<string> => {
    const id = randomUUIDv7()
    const at = new Date(Date.now() - minutesAgo * MINUTE)
    await app.db.insert(base).values({
      id,
      serverId,
      gameBaseId,
      x: 1,
      y: 2,
      z: 3,
      poi: false,
      firstSeenAt: at,
      lastSeenAt: at,
    })
    return id
  }

  const auth = (
    baseId: string,
    steamId: string,
    minutesAgo: number,
    values: Partial<typeof baseAuth.$inferInsert> = {}
  ) => {
    return app.db.insert(baseAuth).values({
      baseId,
      steamId,
      authorizedAt: new Date(Date.now() - minutesAgo * MINUTE),
      ...values,
    })
  }

  const playerBases = async (
    cookie: string,
    steamId: string,
    query = ''
  ): Promise<PlayerBase[]> => {
    const res = await call(
      app,
      cookie,
      'GET',
      `/api/players/${steamId}/bases${query}`
    )
    expect(res.statusCode).toBe(200)
    return res.json().items
  }

  beforeAll(async () => {
    app = (await startApp()).app
    owner = await asUser(app, 'owner')
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
    const now = new Date()
    await app.db.insert(player).values(
      [ALEX, BO].map((steamId, index) => {
        return {
          organizationId,
          steamId,
          name: index === 0 ? 'Alex' : 'Bo',
          firstSeenAt: now,
          lastSeenAt: now,
        }
      })
    )
    serverA = await insertServer(app, organizationId, 'Bases A')
    serverB = await insertServer(app, organizationId, 'Bases B')

    alexOld = await insertBase(serverA, 1, 60)
    await auth(alexOld, ALEX, 100, {
      owner: true,
      removedAt: new Date(Date.now() - 50 * MINUTE),
      removeReason: 'cleared',
    })
    alexNew = await insertBase(serverA, 2, 10)
    await auth(alexNew, ALEX, 30, { owner: true })
    await auth(alexNew, BO, 20, { inferred: true })
    boOnly = await insertBase(serverA, 3, 5)
    await auth(boOnly, BO, 20)
    alexB = await insertBase(serverB, 4, 15)
    await auth(alexB, ALEX, 40)
  })

  afterAll(async () => {
    await app?.close()
  })

  it('lists every base the player was on, newest first, with all auths', async () => {
    const items = await playerBases(owner, ALEX)
    expect(
      items.map((item) => {
        return item.id
      })
    ).toEqual([alexNew, alexB, alexOld])
    const current = items[0]!
    expect(current.auths).toMatchObject([
      { steamId: ALEX, name: 'Alex', owner: true, removedAt: null },
      { steamId: BO, name: 'Bo', inferred: true },
    ])
    expect(items[2]!.auths[0]).toMatchObject({
      removedAt: expect.any(String),
      removeReason: 'cleared',
    })
  })

  it('filters by server and rejects a server outside the community', async () => {
    const items = await playerBases(owner, ALEX, `?serverId=${serverB}`)
    expect(
      items.map((item) => {
        return item.id
      })
    ).toEqual([alexB])
    const res = await call(
      app,
      owner,
      'GET',
      `/api/players/${ALEX}/bases?serverId=${randomUUIDv7()}`
    )
    expect(res.statusCode).toBe(404)
  })

  it('hides bases on servers the member cannot read', async () => {
    const viewer = await asMember(app, 'base-viewer', [
      { serverId: serverB, role: 'viewer' },
    ])
    const items = await playerBases(viewer, ALEX)
    expect(
      items.map((item) => {
        return item.id
      })
    ).toEqual([alexB])
  })

  it('lists only bases with open auths and only the open players', async () => {
    const res = await call(app, owner, 'GET', `/api/servers/${serverA}/bases`)
    expect(res.statusCode).toBe(200)
    const items = res.json().items as {
      id: string
      authorized: { steamId: string; name: string | null; owner: boolean }[]
    }[]
    expect(
      items
        .map((item) => {
          return item.id
        })
        .sort()
    ).toEqual([alexNew, boOnly].sort())
    const current = items.find((item) => {
      return item.id === alexNew
    })!
    expect(current.authorized).toMatchObject([
      { steamId: ALEX, name: 'Alex', owner: true },
      { steamId: BO, name: 'Bo', owner: false },
    ])
  })

  it('rejects a server outside the community and one the member cannot read', async () => {
    const missing = await call(
      app,
      owner,
      'GET',
      `/api/servers/${randomUUIDv7()}/bases`
    )
    expect(missing.statusCode).toBe(404)
    const viewer = await asMember(app, 'base-viewer-b', [
      { serverId: serverB, role: 'viewer' },
    ])
    const res = await call(app, viewer, 'GET', `/api/servers/${serverA}/bases`)
    expect(res.statusCode).toBe(403)
  })
})
