import { randomUUIDv7 } from 'node:crypto'
import {
  auditLog,
  eq,
  organization,
  organizationSettings,
  player,
  playerSession,
  playerSnapshot,
  user,
  watchedPlayer,
} from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { computeFlags } from '#lib/player-flags.js'
import { DAY_MS } from '#lib/schemas.js'
import { pollWatched, purgePolled } from '#rcon/watch.js'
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

const MINUTE = 60_000

const playerData = (steamId: string, health: number) => {
  return {
    steamId,
    displayName: 'Rook',
    location: { x: 1, y: 2, z: 3 },
    health,
    isDead: false,
    xp: 10,
    money: 20,
    temperature: 36,
    food: 50,
    maxFood: 100,
    water: 60,
    maxWater: 100,
    skills: [],
    blueprints: [],
  }
}

describe('watched players', () => {
  let app: FastifyInstance
  let owner = ''
  let admin = ''
  let member = ''
  let ownerId = ''
  let organizationId = ''
  let otherOrganizationId = ''
  let counter = 0
  const stubs = stubFactory()

  const steamId = (): string => {
    counter += 1
    return `7656119810${String(counter).padStart(7, '0')}`
  }

  const create = async () => {
    counter += 1
    const res = await call(app, owner, 'POST', '/api/servers', {
      name: `Watch ${counter}`,
      host: `watch${counter}.example.com`,
      port: 27_015,
      password: 'rcon-secret',
    })
    expect(res.statusCode).toBe(201)
    const { id, host } = res.json() as { id: string; host: string }
    return { id, stub: stubs.latest(host)! }
  }

  const online = async (): Promise<{ id: string; stub: StubRcon }> => {
    const made = await create()
    made.stub.handlers.set('getplayers', () => {
      return { players: [] }
    })
    made.stub.becomeReady()
    await vi.waitFor(() => {
      expect(app.rcon.status(made.id).state).toBe('online')
    })
    await settle(app, made.stub)
    return made
  }

  const answerPlayer = (stub: StubRcon, id: string, health = 90) => {
    stub.handlers.set('playerdata', () => {
      return playerData(id, health)
    })
    stub.handlers.set('servercombatlog', () => {
      return { steamId: id, lines: ['hit'] }
    })
    stub.handlers.set('playerinv', () => {
      return { steamId: id, nodes: [] }
    })
    stub.handlers.set('playerparty', () => {
      return { parties: [] }
    })
  }

  const join = (serverId: string, id: string, left = false) => {
    return app.db.insert(playerSession).values({
      serverId,
      steamId: id,
      joinedAt: new Date(),
      leftAt: left ? new Date() : null,
      name: 'Rook',
    })
  }

  const seen = async (id: string) => {
    await app.db.insert(player).values({
      organizationId,
      steamId: id,
      name: 'Rook',
      firstSeenAt: new Date(),
      lastSeenAt: new Date(),
    })
    return id
  }

  const watch = (id: string, serverIds: string[] = []) => {
    return app.db
      .insert(watchedPlayer)
      .values({ organizationId, steamId: id, reason: 'x', serverIds })
  }

  const snapshots = (serverId: string) => {
    return app.db
      .select()
      .from(playerSnapshot)
      .where(eq(playerSnapshot.serverId, serverId))
  }

  const poll = (now?: number) => {
    return pollWatched(
      { db: app.db, redis: app.redis, rcon: app.rcon, log: app.log },
      now
    )
  }

  beforeAll(async () => {
    app = (await startApp({}, { createRcon: stubs.createRcon })).app
    owner = await asUser(app, 'owner')
    admin = await asUser(app, 'admin')
    member = await asMember(app, 'member', [{ serverId: null, role: 'viewer' }])
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
    const [row] = await app.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, 'owner@example.com'))
    ownerId = row!.id
    otherOrganizationId = randomUUIDv7()
    await app.db.insert(organization).values({
      id: otherOrganizationId,
      name: 'Other',
      slug: 'other',
      createdAt: new Date(),
    })
  })

  afterAll(async () => {
    await app?.close()
  })

  describe('/api/players/watched', () => {
    it('adds a player, audits it and refuses a second add', async () => {
      const id = await seen(steamId())
      const server = await insertServer(app, organizationId)
      const res = await call(app, admin, 'POST', '/api/players/watched', {
        steamId: id,
        reason: 'suspected cheating',
        serverIds: [server],
      })
      expect(res.statusCode).toBe(201)
      expect(res.json()).toEqual({
        steamId: id,
        reason: 'suspected cheating',
        serverIds: [server],
        addedByUserId: expect.any(String),
        createdAt: expect.any(String),
      })
      await vi.waitFor(async () => {
        const rows = await app.db
          .select()
          .from(auditLog)
          .where(eq(auditLog.target, id))
        expect(
          rows.map((row) => {
            return row.action
          })
        ).toContain('player.watch')
      })

      const again = await call(app, admin, 'POST', '/api/players/watched', {
        steamId: id,
        reason: 'again',
      })
      expect(again.statusCode).toBe(409)
      expect(again.json().code).toBe('PLAYER_ALREADY_WATCHED')
    })

    it('refuses a player the panel has not seen', async () => {
      const res = await call(app, owner, 'POST', '/api/players/watched', {
        steamId: steamId(),
        reason: 'unseen',
      })
      expect(res.statusCode).toBe(404)
      expect(res.json().code).toBe('PLAYER_NOT_FOUND')
    })

    it('defaults to every server and rejects bad input', async () => {
      const id = await seen(steamId())
      const res = await call(app, owner, 'POST', '/api/players/watched', {
        steamId: id,
        reason: 'new account',
      })
      expect(res.statusCode).toBe(201)
      expect(res.json()).toMatchObject({
        serverIds: [],
        addedByUserId: ownerId,
      })

      const post = (body: object) => {
        return call(app, owner, 'POST', '/api/players/watched', body)
      }
      expect((await post({ steamId: 'nope', reason: 'x' })).statusCode).toBe(
        400
      )
      expect((await post({ steamId: steamId(), reason: '' })).statusCode).toBe(
        400
      )
    })

    it('rejects a server of another community', async () => {
      const foreign = await insertServer(app, otherOrganizationId)
      const res = await call(app, owner, 'POST', '/api/players/watched', {
        steamId: await seen(steamId()),
        reason: 'x',
        serverIds: [foreign],
      })
      expect(res.statusCode).toBe(404)
      expect(res.json().code).toBe('SERVER_NOT_FOUND')
    })

    it('lets a member read but not change the list', async () => {
      const id = steamId()
      await watch(id)
      const listed = await call(app, member, 'GET', '/api/players/watched')
      expect(listed.statusCode).toBe(200)
      const post = await call(app, member, 'POST', '/api/players/watched', {
        steamId: steamId(),
        reason: 'x',
      })
      const patch = await call(
        app,
        member,
        'PATCH',
        `/api/players/watched/${id}`,
        { reason: 'y' }
      )
      const del = await call(
        app,
        member,
        'DELETE',
        `/api/players/watched/${id}`
      )
      expect([post.statusCode, patch.statusCode, del.statusCode]).toEqual([
        403, 403, 403,
      ])
    })

    it('lists, searches and keeps communities apart', async () => {
      const mine = steamId()
      const theirs = steamId()
      await app.db.insert(watchedPlayer).values([
        {
          organizationId,
          steamId: mine,
          reason: 'findable-reason',
        },
        { organizationId: otherOrganizationId, steamId: theirs, reason: 'x' },
      ])
      const res = await call(
        app,
        member,
        'GET',
        '/api/players/watched?q=findable-reason'
      )
      expect(res.json().items).toEqual([
        expect.objectContaining({ steamId: mine, reason: 'findable-reason' }),
      ])
      const all = await call(
        app,
        member,
        'GET',
        '/api/players/watched?limit=100'
      )
      const ids = all.json().items.map((item: { steamId: string }) => {
        return item.steamId
      })
      expect(ids).toContain(mine)
      expect(ids).not.toContain(theirs)
    })

    it('gets one entry and answers 404 for an unwatched player', async () => {
      const id = await seen(steamId())
      await watch(id)
      const found = await call(app, member, 'GET', `/api/players/watched/${id}`)
      expect(found.statusCode).toBe(200)
      expect(found.json()).toMatchObject({ steamId: id, reason: 'x' })
      const missing = await call(
        app,
        member,
        'GET',
        `/api/players/watched/${steamId()}`
      )
      expect(missing.statusCode).toBe(404)
      expect(missing.json().code).toBe('WATCH_NOT_FOUND')
    })

    it('updates the reason and servers and audits it', async () => {
      const id = steamId()
      await watch(id)
      const server = await insertServer(app, organizationId)
      const res = await call(
        app,
        admin,
        'PATCH',
        `/api/players/watched/${id}`,
        {
          reason: 'confirmed',
          serverIds: [server],
        }
      )
      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject({
        steamId: id,
        reason: 'confirmed',
        serverIds: [server],
      })
      const empty = await call(
        app,
        admin,
        'PATCH',
        `/api/players/watched/${id}`,
        {}
      )
      expect(empty.json()).toMatchObject({ reason: 'confirmed' })
      await vi.waitFor(async () => {
        const rows = await app.db
          .select()
          .from(auditLog)
          .where(eq(auditLog.target, id))
        expect(
          rows.map((row) => {
            return row.action
          })
        ).toContain('player.update_watch')
      })
    })

    it('removes a player and audits it', async () => {
      const id = steamId()
      await watch(id)
      const res = await call(app, admin, 'DELETE', `/api/players/watched/${id}`)
      expect(res.statusCode).toBe(204)
      await vi.waitFor(async () => {
        const rows = await app.db
          .select()
          .from(auditLog)
          .where(eq(auditLog.target, id))
        expect(
          rows.map((row) => {
            return row.action
          })
        ).toContain('player.unwatch')
      })
      const again = await call(
        app,
        admin,
        'DELETE',
        `/api/players/watched/${id}`
      )
      expect(again.statusCode).toBe(404)
      expect(again.json().code).toBe('WATCH_NOT_FOUND')
    })

    it("cannot touch another community's entry", async () => {
      const id = steamId()
      await app.db.insert(watchedPlayer).values({
        organizationId: otherOrganizationId,
        steamId: id,
        reason: 'x',
      })
      const patch = await call(
        app,
        owner,
        'PATCH',
        `/api/players/watched/${id}`,
        {
          reason: 'y',
        }
      )
      const del = await call(app, owner, 'DELETE', `/api/players/watched/${id}`)
      expect([patch.statusCode, del.statusCode]).toEqual([404, 404])
      const [row] = await app.db
        .select()
        .from(watchedPlayer)
        .where(eq(watchedPlayer.steamId, id))
      expect(row?.reason).toBe('x')
    })
  })

  describe('server roles', () => {
    const moderator = (name: string, ...serverIds: (string | null)[]) => {
      return asMember(
        app,
        name,
        serverIds.map((serverId) => {
          return { serverId, role: 'moderator' as const }
        })
      )
    }

    it('refuses watching every server unless the caller moderates all', async () => {
      const { id: first } = await create()
      const { id: second } = await create()
      const some = await moderator('watch-some', first)
      const all = await moderator('watch-all', null)
      const post = async (cookie: string, serverIds: string[]) => {
        return call(app, cookie, 'POST', '/api/players/watched', {
          steamId: await seen(steamId()),
          reason: 'x',
          serverIds,
        })
      }
      const refused = await post(some, [])
      expect(refused.statusCode).toBe(403)
      expect(refused.json().code).toBe('PERMISSION_DENIED')
      expect((await post(some, [first, second])).statusCode).toBe(403)
      expect((await post(all, [])).statusCode).toBe(201)
    })

    it('lets a moderator watch a server they moderate', async () => {
      const { id: first } = await create()
      const some = await moderator('watch-one', first)
      const id = await seen(steamId())
      const res = await call(app, some, 'POST', '/api/players/watched', {
        steamId: id,
        reason: 'x',
        serverIds: [first],
      })
      expect(res.statusCode).toBe(201)
    })

    it('refuses update and unwatch for a watch covering an unmoderated server', async () => {
      const { id: first } = await create()
      const { id: second } = await create()
      const some = await moderator('watch-edit', first)
      const wide = steamId()
      const narrow = steamId()
      await watch(wide, [first, second])
      await watch(narrow, [first])
      const patch = (cookie: string, id: string, body: object) => {
        return call(app, cookie, 'PATCH', `/api/players/watched/${id}`, body)
      }

      expect((await patch(some, wide, { reason: 'y' })).statusCode).toBe(403)
      expect(
        (await call(app, some, 'DELETE', `/api/players/watched/${wide}`))
          .statusCode
      ).toBe(403)
      expect(
        (await patch(some, narrow, { serverIds: [first, second] })).statusCode
      ).toBe(403)
      expect((await patch(some, narrow, { reason: 'y' })).statusCode).toBe(200)
      expect(
        (await call(app, some, 'DELETE', `/api/players/watched/${narrow}`))
          .statusCode
      ).toBe(204)
    })
  })

  describe('watched flag', () => {
    it('flags a watched player in their community only', async () => {
      const id = steamId()
      const [other] = [steamId()]
      await watch(id)
      const mine = await computeFlags(app.db, organizationId, [id, other])
      expect(mine.get(id)).toEqual(['watched'])
      expect(mine.get(other)).toEqual([])
      const theirs = await computeFlags(app.db, otherOrganizationId, [id])
      expect(theirs.get(id)).toEqual([])
    })
  })

  describe('watch interval setting', () => {
    it('defaults to 15 minutes and keeps the bounds', async () => {
      const get = await call(app, member, 'GET', '/api/community')
      expect(get.json().watchIntervalMinutes).toBe(15)
      const put = (watchIntervalMinutes: number) => {
        return call(app, owner, 'PATCH', '/api/community', {
          watchIntervalMinutes,
        })
      }
      expect((await put(0)).statusCode).toBe(400)
      expect((await put(1441)).statusCode).toBe(400)
      expect((await put(5)).json().watchIntervalMinutes).toBe(5)
      expect(
        (await call(app, member, 'GET', '/api/community')).json()
      ).toMatchObject({ watchIntervalMinutes: 5 })
      await app.db.delete(organizationSettings)
    })

    it('keeps the position interval at 0 or 5 to 300', async () => {
      const put = (positionIntervalSeconds: number) => {
        return call(app, owner, 'PATCH', '/api/community', {
          positionIntervalSeconds,
        })
      }
      expect((await put(3)).statusCode).toBe(400)
      expect((await put(301)).statusCode).toBe(400)
      expect((await put(0)).json().positionIntervalSeconds).toBe(0)
      expect((await put(5)).json().positionIntervalSeconds).toBe(5)
      await app.db.delete(organizationSettings)
    })
  })

  describe('polling', () => {
    it('snapshots all four kinds for an online watched player', async () => {
      const { id: serverId, stub } = await online()
      const id = steamId()
      answerPlayer(stub, id)
      await join(serverId, id)
      await watch(id)

      await poll()

      const rows = await snapshots(serverId)
      expect(
        rows
          .map((row) => {
            return row.kind
          })
          .sort()
      ).toEqual(['combatlog', 'inventory', 'party', 'playerdata'])
      for (const row of rows) {
        expect(row).toMatchObject({
          steamId: id,
          polled: true,
          requestedByUserId: null,
        })
      }
    })

    it('skips offline players, unwatched servers, other players and offline servers', async () => {
      const { id: serverId, stub } = await online()
      const { id: elsewhere } = await online()
      const left = steamId()
      const scoped = steamId()
      const unwatched = steamId()
      const down = await create()
      const downPlayer = steamId()
      for (const id of [left, scoped, unwatched, downPlayer]) {
        answerPlayer(stub, id)
        answerPlayer(down.stub, id)
      }
      await join(serverId, left, true)
      await join(serverId, scoped)
      await join(serverId, unwatched)
      await join(down.id, downPlayer)
      await watch(left)
      await watch(scoped, [elsewhere])
      await watch(downPlayer)

      await poll()

      expect(await snapshots(serverId)).toHaveLength(0)
      expect(await snapshots(down.id)).toHaveLength(0)
      expect(
        stub.sent.some((c) => {
          return c.cmd === 'playerdata'
        })
      ).toBe(false)
    })

    it('writes nothing for unchanged data and waits for the interval', async () => {
      const { id: serverId, stub } = await online()
      const id = steamId()
      answerPlayer(stub, id)
      await join(serverId, id)
      await watch(id)
      const start = Date.now()

      await poll(start)
      expect(await snapshots(serverId)).toHaveLength(4)

      const asked = () => {
        return stub.sent.filter((c) => {
          return c.cmd === 'playerdata'
        }).length
      }
      await poll(start + MINUTE)
      expect(asked()).toBe(1)

      await poll(start + 20 * MINUTE)
      expect(asked()).toBe(2)
      expect(await snapshots(serverId)).toHaveLength(4)

      answerPlayer(stub, id, 40)
      await poll(start + 40 * MINUTE)
      const rows = await snapshots(serverId)
      expect(rows).toHaveLength(5)
      expect(
        rows.filter((row) => {
          return row.kind === 'playerdata'
        })
      ).toHaveLength(2)
    })

    it('uses the interval of the community', async () => {
      await app.db.insert(organizationSettings).values({
        organizationId,
        newAccountDays: 30,
        alertCount: 3,
        alertWindowDays: 7,
        watchIntervalMinutes: 1,
      })
      try {
        const { id: serverId, stub } = await online()
        const id = steamId()
        answerPlayer(stub, id)
        await join(serverId, id)
        await watch(id)
        const start = Date.now()
        await poll(start)
        await poll(start + 2 * MINUTE)
        expect(
          stub.sent.filter((c) => {
            return c.cmd === 'playerdata'
          })
        ).toHaveLength(2)
      } finally {
        await app.db.delete(organizationSettings)
      }
    })

    it('keeps polling the other players when one fails', async () => {
      const { id: serverId, stub } = await online()
      const broken = steamId()
      const fine = steamId()
      answerPlayer(stub, fine)
      stub.handlers.set('playerdata', (data) => {
        const { steamId: asked } = data as { steamId: string }
        if (asked === broken) throw new Error('game said no')
        return playerData(asked, 90)
      })
      await join(serverId, broken)
      await join(serverId, fine)
      await watch(broken)
      await watch(fine)

      await poll()

      const rows = await snapshots(serverId)
      expect(
        rows.some((row) => {
          return row.steamId === fine
        })
      ).toBe(true)
      expect(
        rows.some((row) => {
          return row.steamId === broken
        })
      ).toBe(false)
    })
  })

  describe('retention', () => {
    it('deletes polled rows older than 30 days and nothing else', async () => {
      const serverId = await insertServer(app, organizationId)
      const id = steamId()
      const row = (polled: boolean, days: number) => {
        return {
          serverId,
          steamId: id,
          kind: 'party' as const,
          data: { days, polled },
          polled,
          createdAt: new Date(Date.now() - days * DAY_MS),
        }
      }
      await app.db
        .insert(playerSnapshot)
        .values([row(true, 31), row(true, 29), row(false, 31), row(false, 1)])

      await purgePolled(app.db)

      const left = await snapshots(serverId)
      expect(
        left
          .map((entry) => {
            return [entry.polled, entry.data]
          })
          .sort()
      ).toEqual(
        [
          [false, { days: 31, polled: false }],
          [false, { days: 1, polled: false }],
          [true, { days: 29, polled: true }],
        ].sort()
      )
    })
  })
})
