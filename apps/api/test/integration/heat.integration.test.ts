import { gzipSync } from 'node:zlib'
import {
  organization,
  playerDeath,
  playerPosition,
  server,
  serverWorld,
  sql,
  worldMap,
} from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  asMember,
  asUser,
  call,
  insertServer,
  startApp,
} from '../helpers/integration.js'

const ALEX = '76561198000000001'
const BEN = '76561198000000002'
const CARA = '76561198000000003'
const T0 = 1_800_000_000_000
const HOUR = 3_600_000
const DAY = 24 * HOUR

type Spot = [steamId: string, x: number, z: number]

const at = (seconds: number) => {
  return new Date(T0 + seconds * 1000)
}

// the index of the 20 m square that holds a spot
const cell = (x: number, z: number) => {
  return Math.floor((z + 1880) / 20) * 188 + Math.floor((x + 1880) / 20)
}

// toMatchObject lets extra keys through in an object, but not in a list
const only = (squares: Record<number, number>) => {
  return Object.entries(squares)
}

describe('/api/heat', () => {
  let app: FastifyInstance
  let owner = ''
  let organizationId = ''

  const url = (query: string, hours = 1) => {
    return `/api/heat?from=${T0}&to=${T0 + hours * HOUR}&${query}`
  }
  const heat = async (query: string, cookie = owner, hours = 1) => {
    const res = await call(app, cookie, 'GET', url(query, hours))
    expect(res.statusCode).toBe(200)
    const { cells, values, ...rest } = res.json()
    const squares = only(
      Object.fromEntries(
        cells.map((index: number, i: number) => {
          return [index, values[i]]
        })
      )
    )
    return { ...rest, squares }
  }
  const world = async (serverId: string, seed: string, wipedAt = -100) => {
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
  const positions = async (
    serverId: string,
    frames: [seconds: number, spots: Spot[]][],
    worldId: string | null = null
  ) => {
    await app.db.insert(playerPosition).values(
      frames.map(([seconds, spots]) => {
        return {
          serverId,
          recordedAt: at(seconds),
          worldId,
          steamIds: spots.map(([steamId]) => {
            return BigInt(steamId)
          }),
          x: spots.map(([, x]) => {
            return x
          }),
          y: spots.map(() => {
            return 5
          }),
          z: spots.map(([, , z]) => {
            return z
          }),
        }
      })
    )
  }
  const deaths = async (
    serverId: string,
    spots: [seconds: number, x: number, z: number][]
  ) => {
    await app.db.insert(playerDeath).values(
      spots.map(([seconds, x, z], index) => {
        return {
          serverId,
          occurredAt: at(seconds),
          eventId: `death-${index}`,
          steamId: ALEX,
          cause: 'Bleeding',
          x,
          y: 0,
          z,
        }
      })
    )
  }
  const uploadPlots = async (
    seed: string,
    plots: { x: number; z: number }[]
  ) => {
    await app.db.insert(worldMap).values({
      organizationId,
      seed,
      gameVersion: '1',
      data: gzipSync(JSON.stringify({ plots })),
      uploadedAt: at(0),
    })
  }

  beforeAll(async () => {
    app = (await startApp()).app
    owner = await asUser(app, 'owner')
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
  })

  beforeEach(async () => {
    await app.db.delete(server)
    await app.db.delete(worldMap)
  })

  afterAll(async () => {
    await app?.close()
  })

  it('counts deaths per square', async () => {
    const id = await insertServer(app, organizationId)
    await deaths(id, [
      [10, 0.5, 0.5],
      [20, 19.9, 19.9],
      [30, -0.5, 0.5],
      [40, 1879.5, 1879.5],
      [50, -1879.5, -1879.5],
    ])
    expect(await heat(`kind=deaths&serverId=${id}`)).toEqual({
      seed: null,
      servers: 1,
      every: 1,
      cell: 20,
      cols: 188,
      squares: only({
        [cell(0, 0)]: 2,
        [cell(-1, 0)]: 1,
        [188 * 188 - 1]: 1,
        0: 1,
      }),
      total: 5,
      places: [],
    })
  })

  it('counts different players per square', async () => {
    const id = await insertServer(app, organizationId)
    await positions(id, [
      [
        10,
        [
          [ALEX, 0, 0],
          [BEN, 5, 5],
        ],
      ],
      [
        20,
        [
          [ALEX, 1, 1],
          [BEN, 1870, 1870],
        ],
      ],
    ])
    expect(await heat(`kind=visitors&serverId=${id}`)).toMatchObject({
      squares: only({ [cell(0, 0)]: 2, [cell(1870, 1870)]: 1 }),
      total: 2,
    })
  })

  it('adds up seconds, with the smaller gap around an empty server and 300 at most', async () => {
    const id = await insertServer(app, organizationId)
    await positions(id, [
      [0.001, [[ALEX, 0, 0]]],
      [10.001, [[ALEX, 0, 0]]],
      // everyone left, then two came back
      [
        1000.001,
        [
          [ALEX, 100, 1870],
          [BEN, 100, 1870],
        ],
      ],
      [1020.001, [[ALEX, 100, 1870]]],
      [2000.001, [[ALEX, 500, 500]]],
      [3000.001, [[ALEX, 500, 500]]],
    ])
    expect(await heat(`kind=time&serverId=${id}`)).toMatchObject({
      squares: only({
        [cell(0, 0)]: 20,
        [cell(100, 1870)]: 60,
        [cell(500, 500)]: 600,
      }),
      total: 680,
    })
  })

  it('leaves out points outside the square', async () => {
    const id = await insertServer(app, organizationId)
    await deaths(id, [
      [10, 1880, 0],
      [20, 0, -1900],
    ])
    await positions(id, [
      [
        10,
        [
          [ALEX, 1880, 0],
          [BEN, 0, -1881],
          [CARA, 0, 0],
        ],
      ],
      [20, [[CARA, 0, 0]]],
    ])
    const query = `serverId=${id}`
    expect(await heat(`kind=deaths&${query}`)).toMatchObject({
      squares: only({}),
      total: 0,
    })
    for (const [kind, value] of [
      ['visitors', 1],
      ['time', 20],
    ] as const) {
      const body = await heat(`kind=${kind}&${query}`)
      expect(body.squares).toEqual(only({ [cell(0, 0)]: value }))
      expect(body.total).toBe(value)
    }
  })

  it('adds squares up to the nearest place, a player once', async () => {
    const id = await insertServer(app, organizationId)
    const worldId = await world(id, 'one')
    await uploadPlots('one', [
      { x: 10, z: 10 },
      { x: 110, z: 10 },
      { x: 900, z: 900 },
    ])
    // the middle of 50,10 is 40 m from the first place and 60 from the second
    await positions(
      id,
      [
        [10, [[ALEX, 10, 10]]],
        [
          20,
          [
            [ALEX, 50, 10],
            [BEN, 50, 10],
          ],
        ],
        [30, [[ALEX, 110, 10]]],
        [40, [[CARA, 500, 500]]],
      ],
      worldId
    )
    await deaths(id, [
      [10, 10, 10],
      [20, 50, 10],
      [30, 110, 10],
      [40, 500, 500],
    ])
    const query = `serverId=${id}`
    expect(await heat(`kind=visitors&${query}`)).toMatchObject({
      seed: 'one',
      total: 3,
      places: [
        { x: 10, z: 10, value: 2 },
        { x: 110, z: 10, value: 1 },
      ],
    })
    expect(await heat(`kind=time&${query}`)).toMatchObject({
      total: 50,
      places: [
        { x: 10, z: 10, value: 30 },
        { x: 110, z: 10, value: 10 },
      ],
    })
    expect(await heat(`kind=deaths&${query}`)).toMatchObject({
      total: 4,
      places: [
        { x: 10, z: 10, value: 2 },
        { x: 110, z: 10, value: 1 },
      ],
    })
  })

  it('has no places without a map file', async () => {
    const id = await insertServer(app, organizationId)
    await world(id, 'one')
    await uploadPlots('two', [{ x: 10, z: 10 }])
    await deaths(id, [[10, 10, 10]])
    expect(await heat(`kind=deaths&serverId=${id}`)).toMatchObject({
      total: 1,
      places: [],
    })
  })

  it('leaves out rows of another seed and keeps rows without a world', async () => {
    const id = await insertServer(app, organizationId)
    const before = await world(id, 'old', 15)
    const current = await world(id, 'new', 1800)
    await positions(id, [[20, [[ALEX, 0, 0]]]], before)
    await positions(id, [[10, [[BEN, 100, 0]]]])
    await positions(id, [[2000, [[CARA, 200, 0]]]], current)
    await deaths(id, [
      [10, 100, 0],
      [20, 0, 0],
      [2000, 200, 0],
    ])
    const squares = { [cell(100, 0)]: 1, [cell(200, 0)]: 1 }
    for (const kind of ['visitors', 'deaths']) {
      const body = await heat(`kind=${kind}&serverId=${id}`)
      expect(body.seed).toBe('new')
      expect(body.squares).toEqual(only(squares))
      expect(body.total).toBe(2)
    }
  })

  it('counts all servers on the seed most of them are on', async () => {
    const [a, b, c, unknown] = await Promise.all(
      ['A', 'B', 'C', 'D'].map((name) => {
        return insertServer(app, organizationId, name)
      })
    )
    const worldA = await world(a!, 'most')
    const worldB = await world(b!, 'most')
    const worldC = await world(c!, 'least', -10)
    await positions(a!, [[10, [[ALEX, 0, 0]]]], worldA)
    await positions(b!, [[10, [[ALEX, 0, 0]]]], worldB)
    await positions(c!, [[10, [[BEN, 0, 0]]]], worldC)
    await positions(unknown!, [[10, [[CARA, 0, 0]]]])
    // Alex was on two servers and counts once
    expect(await heat('kind=visitors')).toMatchObject({
      seed: 'most',
      servers: 2,
      squares: only({ [cell(0, 0)]: 1 }),
      total: 1,
    })
  })

  it('gives a tie to the newest wipe', async () => {
    const a = await insertServer(app, organizationId, 'A')
    const b = await insertServer(app, organizationId, 'B')
    await world(a, 'older', -200)
    await world(b, 'newer', -100)
    await deaths(a, [[10, 0, 0]])
    expect(await heat('kind=deaths')).toMatchObject({
      seed: 'newer',
      servers: 1,
      total: 0,
    })
  })

  it('keeps a member to the servers they can read', async () => {
    const a = await insertServer(app, organizationId, 'A')
    const b = await insertServer(app, organizationId, 'B')
    await deaths(a, [[10, 0, 0]])
    await deaths(b, [[10, 100, 0]])
    for (const id of [a, b]) {
      await positions(id, [[10, [[id === a ? ALEX : BEN, 0, 0]]]])
    }
    const viewer = await asMember(app, 'viewer', [
      { serverId: a, role: 'viewer' },
    ])

    expect(await heat('kind=deaths')).toMatchObject({ servers: 2, total: 2 })
    expect(await heat('kind=deaths', viewer)).toMatchObject({
      servers: 1,
      squares: only({ [cell(0, 0)]: 1 }),
      total: 1,
    })
    expect(await heat('kind=visitors', viewer)).toMatchObject({
      servers: 1,
      total: 1,
    })
    expect(await heat(`kind=deaths&serverId=${a}`, viewer)).toMatchObject({
      total: 1,
    })
    for (const kind of ['deaths', 'visitors', 'time']) {
      const res = await call(
        app,
        viewer,
        'GET',
        url(`kind=${kind}&serverId=${b}`)
      )
      expect(res.statusCode).toBe(403)
      expect(res.json().code).toBe('PERMISSION_DENIED')
    }
  })

  it('never counts another community', async () => {
    const mine = await insertServer(app, organizationId)
    await app.db
      .insert(organization)
      .values({
        id: 'other',
        name: 'Other',
        slug: 'other',
        createdAt: at(0),
      })
      .onConflictDoNothing()
    const theirs = await insertServer(app, 'other')
    for (const id of [mine, theirs]) {
      await deaths(id, [[10, 0, 0]])
      await positions(id, [[10, [[id === mine ? ALEX : BEN, 0, 0]]]])
    }
    expect(await heat('kind=deaths')).toMatchObject({ servers: 1, total: 1 })
    expect(await heat('kind=visitors')).toMatchObject({ servers: 1, total: 1 })
    const res = await call(
      app,
      owner,
      'GET',
      url(`kind=deaths&serverId=${theirs}`)
    )
    expect(res.statusCode).toBe(404)
    expect(res.json().code).toBe('SERVER_NOT_FOUND')
  })

  it('rejects a span over 7 days', async () => {
    const ok = await call(app, owner, 'GET', url('kind=deaths', 7 * 24))
    expect(ok.statusCode).toBe(200)
    for (const to of [T0 + 7 * DAY + 1, T0]) {
      const res = await call(
        app,
        owner,
        'GET',
        `/api/heat?kind=deaths&from=${T0}&to=${to}`
      )
      expect(res.statusCode).toBe(400)
    }
  })

  it('counts one row in two over 30,000 rows', async () => {
    const id = await insertServer(app, organizationId)
    const rows = 30_001
    await app.db.execute(sql`
      insert into player_position
      select ${id}, ${at(0).toISOString()}::timestamp + n * interval '10 seconds', null,
        array[${ALEX}::bigint], array[0::smallint], array[0::smallint], array[0::smallint]
      from generate_series(1, ${rows}::int) n
    `)
    const body = await heat(`kind=time&serverId=${id}`, owner, 7 * 24)
    expect(body.every).toBe(2)
    expect(Math.abs(body.total - rows * 10)).toBeLessThanOrEqual(20)
  })
})
