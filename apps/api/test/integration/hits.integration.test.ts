import { randomUUIDv7 } from 'node:crypto'
import {
  eq,
  inArray,
  organization,
  player,
  playerHit,
  server,
} from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  asMember,
  asUser,
  call,
  insertServer,
  settle,
  startApp,
} from '../helpers/integration.js'
import type { StubRcon } from '../helpers/stub-rcon.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const ALEX = '76561198000000001'
const BO = '76561198000000002'
const CY = '76561198000000003'
const AT = { x: 1, y: 2, z: 3 }
const MINUTE = 60_000

describe('player hits', () => {
  let app: FastifyInstance
  let owner = ''
  let organizationId = ''
  let serverA = ''
  let serverB = ''
  let stub: StubRcon
  const stubs = stubFactory()

  const hitEvent = (overrides: Record<string, unknown> = {}) => {
    return {
      name: 'player.hit',
      bulletId: 7,
      shooterSteamId: ALEX,
      shooter: 'Alex',
      weapon: 'rifle',
      shooterLocation: AT,
      shooterLook: { x: 0, y: 0, z: 1 },
      targetSteamId: BO,
      target: 'Bo',
      targetLocation: AT,
      hitLocation: 'head',
      bulletType: 'ammo_556',
      distance: 12.5,
      penetration: 0,
      oldHP: 100,
      newHP: 60,
      ...overrides,
    } as never
  }

  const insertHit = (
    serverId: string,
    minutesAgo: number,
    values: Partial<typeof playerHit.$inferInsert> = {}
  ) => {
    return app.db.insert(playerHit).values({
      serverId,
      occurredAt: new Date(Date.now() - minutesAgo * MINUTE),
      shooterSteamId: ALEX,
      targetSteamId: BO,
      distance: 1,
      penetration: 0,
      oldHp: 100,
      newHp: 90,
      ...values,
    })
  }

  const list = async (cookie: string, steamId: string, query = '') => {
    const res = await call(
      app,
      cookie,
      'GET',
      `/api/players/${steamId}/hits${query}`
    )
    expect(res.statusCode).toBe(200)
    return res.json().items as { serverId: string; distance: number }[]
  }

  beforeAll(async () => {
    app = (await startApp({}, { createRcon: stubs.createRcon })).app
    owner = await asUser(app, 'owner')
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
    const now = new Date()
    await app.db.insert(player).values(
      [ALEX, BO, CY].map((steamId) => {
        return {
          organizationId,
          steamId,
          name: steamId,
          firstSeenAt: now,
          lastSeenAt: now,
        }
      })
    )

    serverA = randomUUIDv7()
    const [row] = await app.db
      .insert(server)
      .values({
        id: serverA,
        organizationId,
        name: 'Hits A',
        host: 'hits-a.example.com',
        port: 27_015,
        password: app.encrypter.encrypt('secret', serverA),
        enabled: false,
      })
      .returning()
    await app.rcon.create({ ...row!, enabled: true })
    stub = stubs.latest('hits-a.example.com')!
    stub.handlers.set('getplayers', () => {
      return { players: [] }
    })
    serverB = await insertServer(app, organizationId, 'Hits B')
  })

  afterAll(async () => {
    await app?.close()
  })

  it('stores an ingested hit with empty strings as null, once per event id', async () => {
    const event = hitEvent({
      shooterSteamId: '',
      shooter: 'turret',
      weapon: '',
    })
    stub.gameEvent(event, 'hit-1')
    stub.gameEvent(event, 'hit-1')
    await settle(app, stub)

    await vi.waitFor(async () => {
      const rows = await app.db
        .select()
        .from(playerHit)
        .where(eq(playerHit.serverId, serverA))
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({
        eventId: 'hit-1',
        bulletId: 7,
        shooterSteamId: null,
        shooter: 'turret',
        weapon: null,
        targetSteamId: BO,
        hitLocation: 'head',
        bulletType: 'ammo_556',
        distance: 12.5,
        oldHp: 100,
        newHp: 60,
        inferred: false,
      })
    })
  })

  it('stores a 0,0,0 position or look as null', async () => {
    const zero = { x: 0, y: 0, z: 0 }
    stub.gameEvent(
      hitEvent({
        shooterLocation: zero,
        shooterLook: zero,
        targetLocation: AT,
      }),
      'hit-zero-shooter'
    )
    stub.gameEvent(hitEvent({ targetLocation: zero }), 'hit-zero-target')
    await settle(app, stub)

    await vi.waitFor(async () => {
      const [shooter] = await app.db
        .select()
        .from(playerHit)
        .where(eq(playerHit.eventId, 'hit-zero-shooter'))
      expect(shooter).toMatchObject({
        shooterX: null,
        shooterY: null,
        shooterZ: null,
        shooterLookX: null,
        shooterLookY: null,
        shooterLookZ: null,
        targetX: 1,
        targetY: 2,
        targetZ: 3,
      })
      const [target] = await app.db
        .select()
        .from(playerHit)
        .where(eq(playerHit.eventId, 'hit-zero-target'))
      expect(target).toMatchObject({
        shooterX: 1,
        shooterLookZ: 1,
        targetX: null,
        targetY: null,
        targetZ: null,
      })
    })
    await app.db
      .delete(playerHit)
      .where(
        inArray(playerHit.eventId, ['hit-zero-shooter', 'hit-zero-target'])
      )
  })

  it('lists hits a player dealt and took, newest first', async () => {
    await insertHit(serverB, 30, { distance: 30 })
    await insertHit(serverB, 20, {
      distance: 20,
      shooterSteamId: BO,
      targetSteamId: ALEX,
    })
    await insertHit(serverB, 10, {
      distance: 10,
      shooterSteamId: BO,
      targetSteamId: CY,
    })

    const alex = await list(owner, ALEX, `?serverId=${serverB}`)
    expect(
      alex.map((hit) => {
        return hit.distance
      })
    ).toEqual([20, 30])
    const cy = await list(owner, CY)
    expect(cy).toHaveLength(1)
    expect(cy[0]).toMatchObject({ serverId: serverB, distance: 10 })
  })

  it('filters by server and rejects a server outside the community', async () => {
    const onA = await list(owner, BO, `?serverId=${serverA}`)
    expect(onA).toHaveLength(1)
    expect(onA[0]!.serverId).toBe(serverA)

    const res = await call(
      app,
      owner,
      'GET',
      `/api/players/${ALEX}/hits?serverId=${randomUUIDv7()}`
    )
    expect(res.statusCode).toBe(404)
  })

  it('hides hits from servers the member cannot read', async () => {
    const viewer = await asMember(app, 'hit-viewer', [
      { serverId: serverB, role: 'viewer' },
    ])
    const seen = await list(viewer, ALEX)
    expect(seen).toHaveLength(2)
    expect(
      seen.every((hit) => {
        return hit.serverId === serverB
      })
    ).toBe(true)
    expect(await list(viewer, ALEX, `?serverId=${serverA}`)).toEqual([])
  })
})
