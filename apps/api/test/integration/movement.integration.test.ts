import {
  organization,
  player,
  playerDeath,
  playerPosition,
  serverWorld,
} from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { asUser, call, insertServer, startApp } from '../helpers/integration.js'

const ALEX = '76561198000000001'
const BEN = '76561198000000002'
const CARA = '76561198000000003'
const T0 = 1_800_000_000_000

const at = (seconds: number) => {
  return new Date(T0 + seconds * 1000)
}

describe('/api/servers/:serverId/movement', () => {
  let app: FastifyInstance
  let owner = ''
  let organizationId = ''

  const url = (serverId: string, query = '') => {
    return `/api/servers/${serverId}/movement?from=${T0}&to=${T0 + 3_600_000}${query}`
  }
  const movement = async (serverId: string, query = '') => {
    const res = await call(app, owner, 'GET', url(serverId, query))
    expect(res.statusCode).toBe(200)
    return res.json()
  }
  const world = async (serverId: string, seed: string, wipedAt: number) => {
    const [row] = await app.db
      .insert(serverWorld)
      .values({
        serverId,
        seed,
        wipedAt: at(wipedAt),
        firstSeenAt: at(wipedAt),
      })
      .returning()
    return row!.id
  }
  const frame = (
    serverId: string,
    seconds: number,
    steamIds: string[],
    worldId: string | null = null
  ) => {
    return {
      serverId,
      recordedAt: at(seconds),
      worldId,
      steamIds: steamIds.map(BigInt),
      x: steamIds.map((_, index) => {
        return 100 + index
      }),
      y: steamIds.map(() => {
        return 5
      }),
      z: steamIds.map((_, index) => {
        return 200 + index
      }),
    }
  }
  const death = (serverId: string, seconds: number, overrides = {}) => {
    return {
      serverId,
      occurredAt: at(seconds),
      eventId: `death-${serverId}-${seconds}`,
      steamId: ALEX,
      cause: 'Bleeding',
      x: 10,
      y: 0,
      z: 20,
      ...overrides,
    }
  }

  beforeAll(async () => {
    app = (await startApp()).app
    owner = await asUser(app, 'owner')
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
    await app.db.insert(player).values(
      [
        [ALEX, 'Alex'],
        [BEN, 'Ben'],
      ].map(([steamId, name]) => {
        return {
          organizationId,
          steamId: steamId!,
          name: name!,
          firstSeenAt: at(0),
          lastSeenAt: at(0),
        }
      })
    )
  })

  afterAll(async () => {
    await app?.close()
  })

  it('lines frame indexes up with the players list', async () => {
    const serverId = await insertServer(app, organizationId, 'Indexes')
    await app.db
      .insert(playerPosition)
      .values([
        frame(serverId, 10, [ALEX, BEN]),
        frame(serverId, 20, [BEN, CARA]),
      ])
    const body = await movement(serverId)
    expect(body.seed).toBeNull()
    expect(body.players).toEqual([
      { steamId: ALEX, name: 'Alex' },
      { steamId: BEN, name: 'Ben' },
      { steamId: CARA, name: CARA },
    ])
    expect(body.frames).toEqual([
      { at: T0 + 10_000, players: [0, 1], x: [100, 101], z: [200, 201] },
      { at: T0 + 20_000, players: [1, 2], x: [100, 101], z: [200, 201] },
    ])
  })

  it('leaves out the from time and keeps the to time', async () => {
    const serverId = await insertServer(app, organizationId, 'Bounds')
    await app.db
      .insert(playerPosition)
      .values([
        frame(serverId, 0, [ALEX]),
        frame(serverId, 10, [ALEX]),
        frame(serverId, 3600, [ALEX]),
      ])
    await app.db
      .insert(playerDeath)
      .values([death(serverId, 0), death(serverId, 3600)])
    const body = await movement(serverId)
    expect(
      body.frames.map((entry: { at: number }) => {
        return entry.at
      })
    ).toEqual([T0 + 10_000, T0 + 3_600_000])
    expect(
      body.deaths.map((entry: { at: number }) => {
        return entry.at
      })
    ).toEqual([T0 + 3_600_000])
  })

  it('keeps the first row of each of 2160 parts over that many rows', async () => {
    const serverId = await insertServer(app, organizationId, 'Thin')
    const rows = Array.from({ length: 3600 }, (_, index) => {
      return frame(serverId, index + 1, [ALEX])
    })
    await app.db.insert(playerPosition).values(rows)
    const body = await movement(serverId)
    expect(body.frames).toHaveLength(2160)
    expect(body.frames[0].at).toBe(T0 + 1000)
    expect(body.frames[1].at).toBe(T0 + 2000)
    const times = body.frames.map((entry: { at: number }) => {
      return entry.at
    })
    expect(times).toEqual(
      [...times].sort((a, b) => {
        return a - b
      })
    )
  })

  it('leaves out rows of another seed', async () => {
    const serverId = await insertServer(app, organizationId, 'Seeds')
    const old = await world(serverId, 'old', -100)
    const current = await world(serverId, 'new', 1800)
    await app.db
      .insert(playerPosition)
      .values([
        frame(serverId, 10, [ALEX], old),
        frame(serverId, 20, [ALEX], null),
        frame(serverId, 2000, [BEN], current),
      ])
    await app.db
      .insert(playerDeath)
      .values([death(serverId, 100), death(serverId, 2000, { steamId: BEN })])
    const body = await movement(serverId)
    expect(body.seed).toBe('new')
    expect(
      body.frames.map((entry: { at: number }) => {
        return entry.at
      })
    ).toEqual([T0 + 20_000, T0 + 2_000_000])
    expect(body.deaths).toHaveLength(1)
    expect(body.players[body.deaths[0].player].steamId).toBe(BEN)
  })

  it('names the killer of a death', async () => {
    const serverId = await insertServer(app, organizationId, 'Deaths')
    await app.db.insert(playerDeath).values([
      death(serverId, 10, {
        killerSteamId: BEN,
        killerName: 'Ben',
        weapon: 'Axe',
      }),
      death(serverId, 20, { killer: 'Turret' }),
      death(serverId, 30),
    ])
    const body = await movement(serverId)
    const [pvp, robot, none] = body.deaths
    expect(body.players[pvp.killer].steamId).toBe(BEN)
    expect(pvp).toMatchObject({ killerName: 'Ben', weapon: 'Axe', player: 0 })
    expect(robot).toMatchObject({ killer: null, killerName: 'Turret' })
    expect(none).toMatchObject({ killer: null, killerName: null, weapon: null })
  })

  it('rejects a span over 24 hours', async () => {
    const serverId = await insertServer(app, organizationId, 'Span')
    const day = 24 * 3_600_000
    const ok = await call(
      app,
      owner,
      'GET',
      `/api/servers/${serverId}/movement?from=${T0}&to=${T0 + day}`
    )
    expect(ok.statusCode).toBe(200)
    const tooLong = await call(
      app,
      owner,
      'GET',
      `/api/servers/${serverId}/movement?from=${T0}&to=${T0 + day + 1}`
    )
    expect(tooLong.statusCode).toBe(400)
  })

  it('answers 404 for another community server', async () => {
    const res = await call(app, owner, 'GET', '/api/servers/nope/movement')
    expect(res.statusCode).toBe(404)
  })
})
