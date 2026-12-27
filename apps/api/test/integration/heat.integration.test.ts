import { randomUUID } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import {
  organization,
  playerDeath,
  playerPosition,
  playerSession,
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
const DAN = '76561198000000004'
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
  // rows of a player are found through their sessions
  const session = async (serverId: string, steamId: string) => {
    await app.db.insert(playerSession).values({
      serverId,
      steamId,
      joinedAt: at(0),
      leftAt: at(100),
      name: 'player',
    })
  }
  const kill = async (
    serverId: string,
    over: Partial<typeof playerDeath.$inferInsert> = {}
  ) => {
    await app.db.insert(playerDeath).values({
      serverId,
      occurredAt: at(10),
      eventId: randomUUID(),
      steamId: ALEX,
      cause: 'Bleeding',
      x: 0,
      y: 0,
      z: 0,
      ...over,
    })
  }
  // n rows, one every step seconds from 'start', each with the same spots
  const run = (
    start: number,
    n: number,
    spots: Spot[],
    step = 60
  ): [number, Spot[]][] => {
    return Array.from({ length: n }, (_, i) => {
      return [start + i * step, spots]
    })
  }
  const uploadPlots = async (
    seed: string,
    plots: { x: number; z: number; safe?: boolean }[]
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
    expect(await heat(`kind=deaths&serverIds=${id}`)).toEqual({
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
      hidden: null,
      reasons: expect.arrayContaining([
        { cell: cell(0, 0), by: 'world', what: 'Bleeding', count: 2 },
      ]),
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
    expect(await heat(`kind=visitors&serverIds=${id}`)).toMatchObject({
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
    expect(await heat(`kind=time&serverIds=${id}`)).toMatchObject({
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
    const query = `serverIds=${id}`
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
    const query = `serverIds=${id}`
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
    expect(await heat(`kind=deaths&serverIds=${id}`)).toMatchObject({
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
      const body = await heat(`kind=${kind}&serverIds=${id}`)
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
    expect(await heat(`kind=deaths&serverIds=${a}`, viewer)).toMatchObject({
      total: 1,
    })
    for (const kind of ['deaths', 'visitors', 'time']) {
      const res = await call(
        app,
        viewer,
        'GET',
        url(`kind=${kind}&serverIds=${b}`)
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
      url(`kind=deaths&serverIds=${theirs}`)
    )
    expect(res.statusCode).toBe(404)
    expect(res.json().code).toBe('SERVER_NOT_FOUND')
  })

  it('counts only the servers asked for', async () => {
    const [a, b, c] = await Promise.all(
      ['A', 'B', 'C'].map((name) => {
        return insertServer(app, organizationId, name)
      })
    )
    for (const id of [a!, b!, c!]) {
      await deaths(id, [[10, 0, 0]])
    }
    const query = `serverIds=${a}&serverIds=${b}`
    expect(await heat(`kind=deaths&${query}`)).toMatchObject({
      servers: 2,
      total: 2,
    })
  })

  it('refuses a list with a server the member cannot read', async () => {
    const a = await insertServer(app, organizationId, 'A')
    const b = await insertServer(app, organizationId, 'B')
    const viewer = await asMember(app, 'some', [
      { serverId: a, role: 'viewer' },
    ])
    const res = await call(
      app,
      viewer,
      'GET',
      url(`kind=deaths&serverIds=${a}&serverIds=${b}`)
    )
    expect(res.statusCode).toBe(403)
    expect(res.headers['cache-control']).toBeUndefined()
  })

  it('counts the world live at the end of the range', async () => {
    const id = await insertServer(app, organizationId)
    const before = await world(id, 'old')
    await world(id, 'new', 7200)
    await positions(id, [[10, [[ALEX, 0, 0]]]], before)
    expect(await heat(`kind=visitors&serverIds=${id}`)).toMatchObject({
      seed: 'old',
      total: 1,
    })
  })

  it('lets the browser cache an answer, per cookie', async () => {
    const ok = await call(app, owner, 'GET', url('kind=deaths'))
    expect(ok.headers['cache-control']).toBe('private, max-age=300')
    expect(String(ok.headers.vary).toLowerCase()).toContain('cookie')
    const bad = await call(app, owner, 'GET', url('kind=nothing'))
    expect(bad.statusCode).toBe(400)
    expect(String(bad.headers['cache-control'])).not.toContain('max-age')
  })

  it('rejects a span over 31 days', async () => {
    const ok = await call(app, owner, 'GET', url('kind=deaths', 31 * 24))
    expect(ok.statusCode).toBe(200)
    for (const to of [T0 + 31 * DAY + 1, T0]) {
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
    const body = await heat(`kind=time&serverIds=${id}`, owner, 7 * 24)
    expect(body.every).toBe(2)
    expect(Math.abs(body.total - rows * 10)).toBeLessThanOrEqual(20)
  })

  describe('longest stay', () => {
    const left = (query = '') => {
      return heat(`kind=time&longestStays=false&${query}`, owner, 8)
    }

    it('leaves out the 3 x 3 squares around the busiest one, for that player only', async () => {
      const id = await insertServer(app, organizationId)
      const frames = new Map<number, Spot[]>()
      const put = (start: number, n: number, spot: Spot) => {
        for (const [seconds] of run(start, n, [spot])) {
          frames.set(seconds, [...(frames.get(seconds) ?? []), spot])
        }
      }
      put(1, 35, [ALEX, 100, 100])
      put(2101, 5, [ALEX, 120, 100])
      put(2401, 5, [ALEX, 100, 160])
      put(2701, 5, [ALEX, 500, 500])
      put(1, 20, [BEN, 100, 100])
      await positions(id, [...frames])
      expect(await left(`serverIds=${id}`)).toMatchObject({
        squares: only({
          [cell(100, 100)]: 1200,
          [cell(100, 160)]: 300,
          [cell(500, 500)]: 300,
        }),
        total: 1800,
        hidden: { players: 1, seconds: 2400 },
      })
      expect(await heat(`kind=time&serverIds=${id}`, owner, 8)).toMatchObject({
        total: 4200,
        hidden: null,
      })
    })

    it('says nothing was left out when asked', async () => {
      const id = await insertServer(app, organizationId)
      await positions(id, run(1, 5, [[ALEX, 100, 100]]))
      expect(await left(`serverIds=${id}`)).toMatchObject({
        total: 300,
        hidden: { players: 0, seconds: 0 },
      })
    })

    it('does not wrap at the edge of the map', async () => {
      const id = await insertServer(app, organizationId)
      await positions(id, [
        ...run(1, 35, [[ALEX, 1870, 0]]),
        ...run(2101, 10, [[ALEX, -1870, 20]]),
      ])
      expect(await left(`serverIds=${id}`)).toMatchObject({
        squares: only({ [cell(-1870, 20)]: 600 }),
        hidden: { players: 1, seconds: 2100 },
      })
    })

    it('keeps a safe plot and the second longest stay of that player', async () => {
      const id = await insertServer(app, organizationId)
      const worldId = await world(id, 'one')
      await uploadPlots('one', [{ x: 100, z: 100, safe: true }])
      await positions(
        id,
        [
          ...run(1, 40, [[ALEX, 100, 100]]),
          ...run(2401, 36, [[ALEX, 500, 500]]),
        ],
        worldId
      )
      expect(await left(`serverIds=${id}`)).toMatchObject({
        squares: only({ [cell(100, 100)]: 2400, [cell(500, 500)]: 2160 }),
        total: 4560,
        hidden: { players: 0, seconds: 0 },
        places: [{ x: 100, z: 100, value: 2400 }],
      })
    })

    it('keeps a stay under 30 minutes', async () => {
      const id = await insertServer(app, organizationId)
      await positions(id, run(1, 29, [[ALEX, 100, 100]]))
      expect(await left(`serverIds=${id}`)).toMatchObject({
        squares: only({ [cell(100, 100)]: 1740 }),
        hidden: { players: 0, seconds: 0 },
      })
    })

    it('keeps a stay under 15% of the time on the server', async () => {
      const id = await insertServer(app, organizationId)
      await positions(id, [
        ...run(1, 7, [[ALEX, 100, 100]], 300),
        ...Array.from({ length: 10 }, (_, i) => {
          return run(2101 + i * 1800, 6, [[ALEX, 300 + i * 100, 300]], 300)
        }).flat(),
      ])
      const body = await left(`serverIds=${id}`)
      expect(body.hidden).toEqual({ players: 0, seconds: 0 })
      expect(body.total).toBe(20_100)
    })

    it('counts per server, not over all of a player', async () => {
      const a = await insertServer(app, organizationId, 'A')
      const b = await insertServer(app, organizationId, 'B')
      await positions(a, run(1, 35, [[ALEX, 100, 100]]))
      await positions(b, [
        ...run(1, 20, [[ALEX, 100, 100]]),
        ...Array.from({ length: 25 }, (_, i) => {
          return run(1201 + i * 900, 15, [[ALEX, -1800 + i * 40, -1000]])
        }).flat(),
      ])
      const body = await left()
      expect(body.squares).toContainEqual([String(cell(100, 100)), 1200])
      expect(body).toMatchObject({
        total: 23_700,
        hidden: { players: 1, seconds: 2100 },
      })
    })
  })

  describe('typical stay', () => {
    it('is the median of the seconds each player spent at the place', async () => {
      const id = await insertServer(app, organizationId)
      const worldId = await world(id, 'one')
      await uploadPlots('one', [{ x: 10, z: 10 }])
      await positions(
        id,
        [
          [
            10,
            [
              [ALEX, 10, 10],
              [BEN, 10, 10],
              [CARA, 10, 10],
            ],
          ],
          [
            20,
            [
              [ALEX, 10, 10],
              [BEN, 10, 10],
            ],
          ],
          [30, [[ALEX, 10, 10]]],
        ],
        worldId
      )
      expect(await heat(`kind=visitors&serverIds=${id}`)).toMatchObject({
        total: 3,
        places: [{ x: 10, z: 10, value: 3, stay: 20 }],
      })
    })

    it('is null when one row stands for more than 6', async () => {
      const id = await insertServer(app, organizationId)
      const worldId = await world(id, 'one')
      await uploadPlots('one', [{ x: 0, z: 0 }])
      await app.db.execute(sql`
        insert into player_position
        select ${id}, ${at(0).toISOString()}::timestamp + n * interval '1 second', ${worldId},
          array[${ALEX}::bigint], array[0::smallint], array[0::smallint], array[0::smallint]
        from generate_series(1, 180001) n
      `)
      const body = await heat(`kind=visitors&serverIds=${id}`, owner, 7 * 24)
      expect(body.every).toBe(7)
      expect(body.places).toEqual([{ x: 0, z: 0, value: 1, stay: null }])
    }, 60_000)
  })

  describe('reasons', () => {
    const seed = async () => {
      const id = await insertServer(app, organizationId)
      const worldId = await world(id, 'one')
      await uploadPlots('one', [{ x: 10, z: 10 }])
      const base = { x: 10, z: 10 }
      await kill(id, {
        eventId: '1',
        killerSteamId: ALEX,
        cause: 'Gun',
        ...base,
      })
      await kill(id, {
        eventId: '2',
        cause: 'Suicide',
        killerSteamId: BEN,
        ...base,
      })
      await kill(id, {
        eventId: '3',
        killerSteamId: BEN,
        weapon: 'rifle_low',
        ...base,
      })
      await kill(id, {
        eventId: '4',
        killerSteamId: BEN,
        weapon: 'rifle_high',
        ...base,
      })
      await kill(id, {
        eventId: '5',
        killerSteamId: BEN,
        weapon: 'bow_ref',
        ...base,
      })
      await kill(id, {
        eventId: '6',
        killerSteamId: BEN,
        weapon: '',
        cause: 'Fall',
        x: 500,
        z: 500,
      })
      await kill(id, {
        eventId: '7',
        killerSteamId: '',
        killer: 'hunter_low_fuel',
        ...base,
      })
      await kill(id, {
        eventId: '8',
        killer: 'hunter_low_fuel',
        weapon: 'rifle_low',
        ...base,
      })
      await kill(id, { eventId: '9', killer: 'turret', x: 500, z: 500 })
      await kill(id, { eventId: '10', killer: '', killerSteamId: '', ...base })
      await kill(id, { eventId: '11', cause: 'Thirst', x: 500, z: 500 })
      await kill(id, {
        eventId: '12',
        cause: 'Bleeding',
        steamId: CARA,
        ...base,
      })
      await kill(id, { eventId: '13', killer: 'hunter', x: 500, z: 500 })
      return { id, worldId }
    }

    it('counts a reason per square, null and empty alike', async () => {
      const { id } = await seed()
      const body = await heat(`kind=deaths&serverIds=${id}`)
      const [a, b] = [cell(10, 10), cell(500, 500)]
      expect(body.total).toBe(13)
      expect(body.reasons).toHaveLength(10)
      expect(body.reasons).toEqual(
        expect.arrayContaining([
          { cell: a, by: 'self', what: 'Gun', count: 1 },
          { cell: a, by: 'self', what: 'Suicide', count: 1 },
          { cell: a, by: 'player', what: 'rifle', count: 2 },
          { cell: a, by: 'player', what: 'bow', count: 1 },
          { cell: a, by: 'machine', what: 'hunter', count: 2 },
          { cell: a, by: 'world', what: 'Bleeding', count: 2 },
          { cell: b, by: 'player', what: 'Fall', count: 1 },
          { cell: b, by: 'machine', what: 'turret', count: 1 },
          { cell: b, by: 'machine', what: 'hunter', count: 1 },
          { cell: b, by: 'world', what: 'Thirst', count: 1 },
        ])
      )
    })

    it('narrows the squares and places, not the reasons', async () => {
      const { id } = await seed()
      const all = await heat(`kind=deaths&serverIds=${id}`)
      const machines = await heat(`kind=deaths&by=machine&serverIds=${id}`)
      expect(machines).toMatchObject({
        total: 4,
        squares: only({ [cell(10, 10)]: 2, [cell(500, 500)]: 2 }),
        places: [{ x: 10, z: 10, value: 2 }],
      })
      expect(machines.reasons).toEqual(all.reasons)
      const sum = (list: { count: number }[]) => {
        return list.reduce((n, { count }) => {
          return n + count
        }, 0)
      }
      expect(sum(machines.reasons)).toBe(all.total)
    })

    it('has no reasons for the other kinds', async () => {
      const { id, worldId } = await seed()
      await positions(id, [[10, [[ALEX, 0, 0]]]], worldId)
      for (const kind of ['visitors', 'time']) {
        expect((await heat(`kind=${kind}&serverIds=${id}`)).reasons).toEqual([])
      }
    })
  })

  describe('one player', () => {
    it('counts only their deaths', async () => {
      const id = await insertServer(app, organizationId)
      await kill(id, { eventId: '1', x: 0, z: 0 })
      await kill(id, { eventId: '2', x: 0, z: 0, steamId: BEN })
      await kill(id, {
        eventId: '3',
        x: 100,
        z: 0,
        steamId: BEN,
        cause: 'Fall',
      })
      const body = await heat(`kind=deaths&steamId=${BEN}&serverIds=${id}`)
      expect(body).toMatchObject({
        total: 2,
        squares: only({ [cell(0, 0)]: 1, [cell(100, 0)]: 1 }),
      })
      expect(body.reasons).toHaveLength(2)
    })

    it('counts only their points, with gaps from their own rows', async () => {
      const id = await insertServer(app, organizationId)
      await positions(id, [
        [
          10,
          [
            [ALEX, 0, 0],
            [BEN, 0, 0],
            [CARA, 300, 300],
          ],
        ],
        [20, [[BEN, 0, 0]]],
        [30, [[BEN, 0, 0]]],
        [
          40,
          [
            [ALEX, 0, 0],
            [BEN, 0, 0],
          ],
        ],
      ])
      await session(id, ALEX)
      const query = `steamId=${ALEX}&serverIds=${id}`
      expect(await heat(`kind=time&${query}`)).toMatchObject({
        squares: only({ [cell(0, 0)]: 60 }),
        total: 60,
      })
      expect(await heat(`kind=visitors&${query}`)).toMatchObject({
        squares: only({ [cell(0, 0)]: 1 }),
        total: 1,
      })
      expect(await heat(`kind=time&longestStays=false&${query}`)).toMatchObject(
        { total: 60, hidden: { players: 0, seconds: 0 } }
      )
    })

    it('answers an unknown player with nothing', async () => {
      const id = await insertServer(app, organizationId)
      await positions(id, [[10, [[ALEX, 0, 0]]]])
      await kill(id)
      for (const kind of ['deaths', 'visitors', 'time']) {
        expect(
          await heat(`kind=${kind}&steamId=${DAN}&serverIds=${id}`)
        ).toMatchObject({ squares: [], total: 0, reasons: [] })
      }
    })
  })
})
