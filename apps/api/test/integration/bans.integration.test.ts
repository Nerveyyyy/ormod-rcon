import { randomUUIDv7 } from 'node:crypto'
import type { ServerGrant } from '@ormod/auth'
import {
  and,
  auditLog,
  ban,
  banServer,
  eq,
  organization,
  player,
  server,
} from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import {
  asMember,
  asUser,
  call,
  settle,
  startApp,
} from '../helpers/integration.js'
import type { StubRcon } from '../helpers/stub-rcon.js'
import { stubFactory } from '../helpers/stub-rcon.js'

interface BanBody {
  id: string
  steamId: string
  liftedAt: string | null
  servers: { serverId: string; status: 'active' | 'lifted' }[]
  failedServerIds: string[]
}

describe('/api/bans', () => {
  let app: FastifyInstance
  let owner = ''
  let admin = ''
  let member = ''
  let organizationId = ''
  let counter = 0
  let steamCounter = 0
  const stubs = stubFactory()

  const steam = () => {
    steamCounter += 1
    return `7656119800001${String(steamCounter).padStart(4, '0')}`
  }

  const goOnline = async (id: string, stub: StubRcon) => {
    stub.becomeReady()
    await vi.waitFor(() => {
      expect(app.rcon.status(id).state).toBe('online')
      expect(
        stub.sent.some((c) => {
          return c.cmd === 'getbans'
        })
      ).toBe(true)
    })
    await settle(app, stub)
  }

  const makeServer = async (
    options: { online?: boolean } = {}
  ): Promise<{ id: string; stub: StubRcon }> => {
    counter += 1
    const res = await app.inject({
      method: 'POST',
      url: '/api/servers',
      headers: { cookie: owner },
      payload: {
        name: `Bans ${counter}`,
        host: `bans${counter}.example.com`,
        port: 27_015,
        password: 'rcon-secret',
      },
    })
    expect(res.statusCode).toBe(201)
    const { id, host } = res.json() as { id: string; host: string }
    const stub = stubs.latest(host)!
    stub.handlers.set('getplayers', () => {
      return { players: [] }
    })
    stub.handlers.set('getbans', () => {
      return { bans: [] }
    })
    if (options.online ?? true) await goOnline(id, stub)
    return { id, stub }
  }

  const otherOrgServer = async (): Promise<{ id: string; stub: StubRcon }> => {
    const [other] = await app.db
      .insert(organization)
      .values({
        id: randomUUIDv7(),
        name: 'Other',
        slug: `other-${randomUUIDv7()}`,
        createdAt: new Date(),
      })
      .returning({ id: organization.id })
    const id = randomUUIDv7()
    const [row] = await app.db
      .insert(server)
      .values({
        id,
        organizationId: other!.id,
        name: 'Theirs',
        host: `theirs-${id}.example.com`,
        port: 27_015,
        password: app.encrypter.encrypt('pw', id),
      })
      .returning()
    app.rcon.add(row!)
    const stub = stubs.latest(row!.host)!
    stub.handlers.set('getplayers', () => {
      return { players: [] }
    })
    stub.handlers.set('getbans', () => {
      return { bans: [] }
    })
    await goOnline(id, stub)
    return { id, stub }
  }

  const sentTo = (stub: StubRcon, cmd: string, steamId: string) => {
    return stub.sent.filter((c) => {
      return (
        c.cmd === cmd && (c.data as { steamId: string }).steamId === steamId
      )
    })
  }

  const banCommands = (stub: StubRcon) => {
    return stub.sent.filter((c) => {
      return c.cmd === 'ban' || c.cmd === 'unban'
    })
  }

  const bansOf = (steamId: string) => {
    return app.db
      .select()
      .from(ban)
      .where(eq(ban.steamId, steamId))
      .orderBy(ban.createdAt)
  }

  const rowsOf = (steamId: string) => {
    return app.db
      .select()
      .from(banServer)
      .where(eq(banServer.steamId, steamId))
      .orderBy(banServer.bannedAt, banServer.id)
  }

  const activeServers = async (steamId: string) => {
    const rows = await rowsOf(steamId)
    return rows
      .filter((row) => {
        return row.liftedAt === null
      })
      .map((row) => {
        return row.serverId
      })
      .sort()
  }

  const placeBan = async (body: object) => {
    const res = await call(app, admin, 'POST', '/api/bans', body)
    expect(res.statusCode).toBe(201)
    return res.json() as BanBody
  }

  const lift = async (banId: string, body?: object) => {
    const res = await call(app, admin, 'POST', `/api/bans/${banId}/lift`, body)
    expect(res.statusCode).toBe(200)
    return res.json() as BanBody
  }

  const gameBan = (stub: StubRcon, steamId: string, reason = 'cheating') => {
    stub.gameEvent({ name: 'player.ban', steamId, reason }, randomUUIDv7())
  }

  const gameUnban = (stub: StubRcon, steamId: string) => {
    stub.gameEvent(
      { name: 'player.unban', steamId, reason: 'unbanned' },
      randomUUIDv7()
    )
  }

  beforeAll(async () => {
    app = (await startApp({}, { createRcon: stubs.createRcon })).app
    owner = await asUser(app, 'owner')
    admin = await asUser(app, 'admin')
    member = await asMember(app, 'member', [{ serverId: null, role: 'viewer' }])
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
  })

  // scope all means every server of the community, so each test starts with
  // none
  beforeEach(async () => {
    const rows = await app.db.select({ id: server.id }).from(server)
    for (const row of rows) app.rcon.remove(row.id)
    await app.db.delete(server)
    await app.db.delete(ban)
  })

  afterAll(async () => {
    await app?.close()
  })

  describe('creating', () => {
    it('bans on every server of the community for scope all', async () => {
      const steamId = steam()
      const first = await makeServer()
      const second = await makeServer()
      const theirs = await otherOrgServer()

      const created = await placeBan({
        steamId,
        reason: 'griefing',
        scope: 'all',
      })
      expect(created.failedServerIds).toEqual([])
      expect(
        created.servers
          .map((row) => {
            return row.serverId
          })
          .sort()
      ).toEqual([first.id, second.id].sort())
      expect(created.servers[0]).toMatchObject({
        status: 'active',
        source: 'panel',
        reason: 'griefing',
        bannedByUserId: expect.any(String),
        liftedAt: null,
      })
      for (const { stub } of [first, second]) {
        expect(sentTo(stub, 'ban', steamId)).toEqual([
          { cmd: 'ban', data: { steamId, reason: 'griefing' } },
        ])
      }
      expect(sentTo(theirs.stub, 'ban', steamId)).toHaveLength(0)

      await vi.waitFor(async () => {
        const [row] = await app.db
          .select()
          .from(auditLog)
          .where(
            and(eq(auditLog.action, 'ban.create'), eq(auditLog.target, steamId))
          )
        expect(row).toMatchObject({ organizationId, channel: 'web' })
      })
    })

    it('sends to and stores rows for the listed server only', async () => {
      const steamId = steam()
      const first = await makeServer()
      const second = await makeServer()

      const created = await placeBan({
        steamId,
        reason: 'griefing',
        scope: 'servers',
        serverIds: [first.id],
      })
      expect(
        created.servers.map((row) => {
          return row.serverId
        })
      ).toEqual([first.id])
      expect(sentTo(first.stub, 'ban', steamId)).toHaveLength(1)
      expect(banCommands(second.stub)).toHaveLength(0)
      expect(await activeServers(steamId)).toEqual([first.id])
    })

    it('bans the online servers and reports the offline ones', async () => {
      const steamId = steam()
      const online = await makeServer()
      const offline = await makeServer({ online: false })

      const created = await placeBan({
        steamId,
        reason: 'griefing',
        scope: 'all',
      })
      expect(created.failedServerIds).toEqual([offline.id])
      expect(await activeServers(steamId)).toEqual([online.id])
      expect(banCommands(offline.stub)).toHaveLength(0)

      // nothing is queued for later
      await goOnline(offline.id, offline.stub)
      await settle(app, offline.stub)
      expect(banCommands(offline.stub)).toHaveLength(0)
      expect(await activeServers(steamId)).toEqual([online.id])
    })

    it('fails with no ban left when every server is offline', async () => {
      const steamId = steam()
      const offline = await makeServer({ online: false })
      const res = await call(app, admin, 'POST', '/api/bans', {
        steamId,
        reason: 'griefing',
        scope: 'servers',
        serverIds: [offline.id],
      })
      expect(res.statusCode).toBe(409)
      expect(res.json().code).toBe('SERVER_OFFLINE')
      expect(await bansOf(steamId)).toHaveLength(0)
      expect(await rowsOf(steamId)).toHaveLength(0)
    })

    it('drops the row of a server that rejects the command', async () => {
      const steamId = steam()
      const good = await makeServer()
      const bad = await makeServer()
      bad.stub.handlers.set('ban', () => {
        throw new Error('socket closed')
      })
      const created = await placeBan({
        steamId,
        reason: 'griefing',
        scope: 'all',
      })
      expect(created.failedServerIds).toEqual([bad.id])
      expect(
        created.servers.map((row) => {
          return row.serverId
        })
      ).toEqual([good.id])
      expect(await activeServers(steamId)).toEqual([good.id])
    })

    it('fails with no ban left when every server rejects the command', async () => {
      const steamId = steam()
      const { stub } = await makeServer()
      stub.handlers.set('ban', () => {
        throw new Error('socket closed')
      })
      const res = await call(app, admin, 'POST', '/api/bans', {
        steamId,
        reason: 'griefing',
        scope: 'all',
      })
      expect(res.statusCode).toBe(502)
      expect(res.json().code).toBe('GAME_COMMAND_FAILED')
      expect(await bansOf(steamId)).toHaveLength(0)
      expect(await rowsOf(steamId)).toHaveLength(0)
    })

    it('skips servers where the player is already banned', async () => {
      const steamId = steam()
      const first = await makeServer()
      const second = await makeServer()
      await placeBan({
        steamId,
        reason: 'first',
        scope: 'servers',
        serverIds: [first.id],
      })
      first.stub.sent.length = 0

      const wider = await placeBan({ steamId, reason: 'wider', scope: 'all' })
      expect(
        wider.servers.map((row) => {
          return row.serverId
        })
      ).toEqual([second.id])
      expect(wider.failedServerIds).toEqual([])
      expect(banCommands(first.stub)).toHaveLength(0)

      const again = await call(app, admin, 'POST', '/api/bans', {
        steamId,
        reason: 'again',
        scope: 'all',
      })
      expect(again.statusCode).toBe(409)
      expect(again.json().code).toBe('PLAYER_ALREADY_BANNED')
      expect(await bansOf(steamId)).toHaveLength(2)
    })

    it('rejects bodies the ban list cannot store', async () => {
      const { id } = await makeServer()
      const steamId = steam()
      const bad: object[] = [
        { steamId, reason: '  ', scope: 'all' },
        { steamId, reason: 'x'.repeat(501), scope: 'all' },
        { steamId: 'Rook', reason: 'x', scope: 'all' },
        { steamId, reason: 'x', scope: 'servers' },
        { steamId, reason: 'x', scope: 'servers', serverIds: [] },
        { steamId, reason: 'x', scope: 'all', serverIds: [id] },
        { steamId, reason: 'a\0b', scope: 'all' },
      ]
      for (const body of bad) {
        const res = await call(app, admin, 'POST', '/api/bans', body)
        expect(res.statusCode, JSON.stringify(body)).toBe(400)
      }
      expect(await bansOf(steamId)).toHaveLength(0)
    })

    it('answers 404 for a server of another community', async () => {
      const steamId = steam()
      const theirs = await otherOrgServer()
      const res = await call(app, admin, 'POST', '/api/bans', {
        steamId,
        reason: 'x',
        scope: 'servers',
        serverIds: [theirs.id],
      })
      expect(res.statusCode).toBe(404)
      expect(res.json().code).toBe('SERVER_NOT_FOUND')
      expect(await bansOf(steamId)).toHaveLength(0)
    })
  })

  describe('lifting', () => {
    it('unbans on the online servers and keeps offline rows active', async () => {
      const steamId = steam()
      const first = await makeServer()
      const second = await makeServer()
      const later = await makeServer()
      const created = await placeBan({ steamId, reason: 'x', scope: 'all' })
      app.rcon.remove(later.id)

      const lifted = await lift(created.id, { reason: 'appealed' })
      expect(lifted.failedServerIds).toEqual([later.id])
      expect(lifted.liftedAt).toBeNull()
      for (const { stub } of [first, second]) {
        expect(sentTo(stub, 'unban', steamId)).toEqual([
          { cmd: 'unban', data: { steamId } },
        ])
      }
      expect(sentTo(later.stub, 'unban', steamId)).toHaveLength(0)
      expect(await activeServers(steamId)).toEqual([later.id])
      const byServer = new Map(
        lifted.servers.map((row) => {
          return [row.serverId, row]
        })
      )
      expect(byServer.get(first.id)).toMatchObject({
        status: 'lifted',
        liftSource: 'panel',
        liftReason: 'appealed',
        liftedByUserId: expect.any(String),
      })
      expect(byServer.get(later.id)).toMatchObject({ status: 'active' })

      await vi.waitFor(async () => {
        const [row] = await app.db
          .select()
          .from(auditLog)
          .where(
            and(
              eq(auditLog.action, 'ban.lift'),
              eq(auditLog.target, created.id)
            )
          )
        expect(row).toMatchObject({ targetLabel: steamId, channel: 'web' })
      })
    })

    it('answers 409 and marks nothing when every server is offline', async () => {
      const steamId = steam()
      const only = await makeServer()
      const created = await placeBan({ steamId, reason: 'x', scope: 'all' })
      app.rcon.remove(only.id)

      const res = await call(
        app,
        admin,
        'POST',
        `/api/bans/${created.id}/lift`,
        {}
      )
      expect(res.statusCode).toBe(409)
      expect(res.json().code).toBe('SERVER_OFFLINE')
      expect(await activeServers(steamId)).toEqual([only.id])
    })

    it('lifts the ban once its last row is lifted and keeps the rows', async () => {
      const steamId = steam()
      const { stub } = await makeServer()
      const created = await placeBan({ steamId, reason: 'x', scope: 'all' })
      const lifted = await lift(created.id, { reason: 'appealed' })
      expect(lifted).toMatchObject({
        failedServerIds: [],
        liftReason: 'appealed',
        liftedByUserId: expect.any(String),
      })
      expect(lifted.liftedAt).toEqual(expect.any(String))
      expect(sentTo(stub, 'unban', steamId)).toHaveLength(1)

      // the game's echo finds nothing left to lift
      gameUnban(stub, steamId)
      await settle(app, stub)
      const rows = await rowsOf(steamId)
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({ liftSource: 'panel', reason: 'x' })
    })

    it('puts a row back when the server rejects the unban', async () => {
      const steamId = steam()
      const { id, stub } = await makeServer()
      const created = await placeBan({ steamId, reason: 'x', scope: 'all' })
      stub.handlers.set('unban', () => {
        throw new Error('socket closed')
      })
      const lifted = await lift(created.id)
      expect(lifted.failedServerIds).toEqual([id])
      expect(lifted.liftedAt).toBeNull()
      expect(await activeServers(steamId)).toEqual([id])
      expect((await rowsOf(steamId))[0]).toMatchObject({
        liftSource: null,
        liftedByUserId: null,
      })
    })

    it('answers 409 for a ban that is already lifted and 404 for an unknown one', async () => {
      await makeServer()
      const created = await placeBan({
        steamId: steam(),
        reason: 'x',
        scope: 'all',
      })
      await lift(created.id)
      const again = await call(
        app,
        admin,
        'POST',
        `/api/bans/${created.id}/lift`
      )
      expect(again.statusCode).toBe(409)
      expect(again.json().code).toBe('BAN_ALREADY_LIFTED')
      const missing = await call(
        app,
        admin,
        'POST',
        `/api/bans/${randomUUIDv7()}/lift`
      )
      expect(missing.statusCode).toBe(404)
      expect(missing.json().code).toBe('BAN_NOT_FOUND')
    })

    it('makes a new row when the player is banned again', async () => {
      const steamId = steam()
      const { id } = await makeServer()
      const first = await placeBan({ steamId, reason: 'one', scope: 'all' })
      await lift(first.id)
      const second = await placeBan({ steamId, reason: 'two', scope: 'all' })
      expect(second.id).not.toBe(first.id)

      const rows = await rowsOf(steamId)
      expect(
        rows.map((row) => {
          return [row.banId, row.reason]
        })
      ).toEqual([
        [first.id, 'one'],
        [second.id, 'two'],
      ])
      expect(await activeServers(steamId)).toEqual([id])
    })
  })

  describe('game events', () => {
    it('changes nothing for the echo of a panel ban', async () => {
      const steamId = steam()
      const { stub } = await makeServer()
      await placeBan({ steamId, reason: 'griefing', scope: 'all' })
      gameBan(stub, steamId, 'griefing')
      await settle(app, stub)
      expect(await bansOf(steamId)).toHaveLength(1)
      expect(await rowsOf(steamId)).toHaveLength(1)
    })

    it('lifts only that server when the game unbans a panel ban', async () => {
      const steamId = steam()
      const first = await makeServer()
      const second = await makeServer()
      const created = await placeBan({ steamId, reason: 'x', scope: 'all' })
      first.stub.sent.length = 0
      second.stub.sent.length = 0

      gameUnban(first.stub, steamId)
      await settle(app, first.stub)
      expect(await activeServers(steamId)).toEqual([second.id])
      const [row] = (await rowsOf(steamId)).filter((entry) => {
        return entry.serverId === first.id
      })
      expect(row).toMatchObject({ liftSource: 'game', liftedByUserId: null })
      expect((await bansOf(steamId))[0]!.liftedAt).toBeNull()

      // the player rejoins, the server reconnects, and the panel stays quiet
      first.stub.gameEvent(
        { name: 'player.join', steamId, displayName: 'Alex', ip: '1.2.3.4' },
        randomUUIDv7()
      )
      await settle(app, first.stub)
      first.stub.becomeReady()
      await vi.waitFor(() => {
        expect(
          first.stub.sent.some((c) => {
            return c.cmd === 'getbans'
          })
        ).toBe(true)
      })
      await settle(app, first.stub)
      expect(banCommands(first.stub)).toEqual([])
      expect(banCommands(second.stub)).toEqual([])
      expect(await activeServers(steamId)).toEqual([second.id])

      const res = await call(app, member, 'GET', `/api/bans/${created.id}`)
      const statuses = (res.json() as BanBody).servers.map((entry) => {
        return `${entry.serverId}:${entry.status}`
      })
      expect(statuses.sort()).toEqual(
        [`${first.id}:lifted`, `${second.id}:active`].sort()
      )
    })

    it('lifts the ban when the game unbans its last active row', async () => {
      const steamId = steam()
      const { stub } = await makeServer()
      await placeBan({ steamId, reason: 'x', scope: 'all' })
      gameUnban(stub, steamId)
      await settle(app, stub)
      const [row] = await bansOf(steamId)
      expect(row!.liftedAt).not.toBeNull()
      expect(row).toMatchObject({ liftedByUserId: null, liftReason: null })
      expect(await rowsOf(steamId)).toHaveLength(1)
    })

    it('imports an in-game ban and merges it across servers', async () => {
      const steamId = steam()
      const first = await makeServer()
      const second = await makeServer()
      gameBan(first.stub, steamId)
      await settle(app, first.stub)
      gameBan(second.stub, steamId)
      await settle(app, second.stub)

      const bans = await bansOf(steamId)
      expect(bans).toHaveLength(1)
      expect(bans[0]).toMatchObject({
        source: 'game',
        scope: 'servers',
        reason: 'cheating',
        createdByUserId: null,
      })
      expect(await activeServers(steamId)).toEqual([first.id, second.id].sort())
      expect((await rowsOf(steamId))[0]).toMatchObject({
        source: 'game',
        bannedByUserId: null,
      })

      gameUnban(first.stub, steamId)
      await settle(app, first.stub)
      expect((await bansOf(steamId))[0]!.liftedAt).toBeNull()
      gameUnban(second.stub, steamId)
      await settle(app, second.stub)
      expect((await bansOf(steamId))[0]!.liftedAt).not.toBeNull()
      expect(banCommands(first.stub)).toEqual([])
      expect(banCommands(second.stub)).toEqual([])
    })

    it('adds a new row for an in-game ban after a lift', async () => {
      const steamId = steam()
      const { stub } = await makeServer()
      gameBan(stub, steamId, 'one')
      gameUnban(stub, steamId)
      gameBan(stub, steamId, 'two')
      await settle(app, stub)
      const rows = await rowsOf(steamId)
      expect(
        rows.map((row) => {
          return [row.reason, row.liftedAt === null]
        })
      ).toEqual([
        ['one', false],
        ['two', true],
      ])
      expect(await bansOf(steamId)).toHaveLength(2)
    })
  })

  describe('ban list on ready', () => {
    it('imports and lifts from the game list and sends nothing', async () => {
      const panelGone = steam()
      const gameGone = steam()
      const kept = steam()
      const unknown = steam()
      const first = await makeServer()
      const second = await makeServer()

      await placeBan({ steamId: panelGone, reason: 'panel', scope: 'all' })
      await placeBan({ steamId: kept, reason: 'kept', scope: 'all' })
      gameBan(first.stub, gameGone)
      await settle(app, first.stub)
      for (const { stub } of [first, second]) stub.sent.length = 0

      first.stub.handlers.set('getbans', () => {
        return {
          bans: [
            { steamId: kept, reason: 'kept' },
            { steamId: unknown, reason: 'in game' },
          ],
        }
      })
      first.stub.becomeReady()
      await vi.waitFor(async () => {
        expect(await activeServers(panelGone)).toEqual([second.id])
        expect(await activeServers(gameGone)).toEqual([])
        expect(await activeServers(unknown)).toEqual([first.id])
      })
      expect(await activeServers(kept)).toEqual([first.id, second.id].sort())
      const lifted = (await rowsOf(panelGone)).find((row) => {
        return row.serverId === first.id
      })
      expect(lifted).toMatchObject({ liftSource: 'game' })
      expect((await bansOf(panelGone))[0]!.liftedAt).toBeNull()
      expect((await bansOf(gameGone))[0]!.liftedAt).not.toBeNull()
      expect((await bansOf(unknown))[0]).toMatchObject({
        source: 'game',
        reason: 'in game',
      })
      expect(banCommands(first.stub)).toEqual([])
      expect(banCommands(second.stub)).toEqual([])
    })
  })

  describe('reading', () => {
    it('lists with filters', async () => {
      const first = await makeServer()
      const second = await makeServer()
      const one = steam()
      const two = steam()
      const three = steam()
      const panel = await placeBan({ steamId: one, reason: 'a', scope: 'all' })
      await placeBan({
        steamId: two,
        reason: 'b',
        scope: 'servers',
        serverIds: [first.id],
      })
      gameBan(second.stub, three)
      await settle(app, second.stub)
      await lift(panel.id)

      const list = async (query: string) => {
        const res = await call(app, member, 'GET', `/api/bans${query}`)
        expect(res.statusCode).toBe(200)
        return (res.json() as { items: { steamId: string }[] }).items.map(
          (item) => {
            return item.steamId
          }
        )
      }
      expect((await list('')).sort()).toEqual([one, two, three].sort())
      expect(await list('?active=true')).not.toContain(one)
      expect(await list('?active=false')).toEqual([one])
      expect(await list(`?steamId=${two}`)).toEqual([two])
      expect(await list('?source=game')).toEqual([three])
      expect((await list(`?serverId=${first.id}`)).sort()).toEqual(
        [one, two].sort()
      )
      expect(await list(`?serverId=${first.id}&active=true`)).toEqual([two])
      expect((await list(`?serverId=${second.id}`)).sort()).toEqual(
        [one, three].sort()
      )
      expect(await list('?limit=1')).toHaveLength(1)
    })

    it('names the player and the members who banned and lifted', async () => {
      const first = await makeServer()
      const second = await makeServer()
      const seen = steam()
      const unseen = steam()
      const gameSide = steam()
      await app.db.insert(player).values({
        organizationId,
        steamId: seen,
        name: 'Alex',
        firstSeenAt: new Date(),
        lastSeenAt: new Date(),
      })
      const panel = await placeBan({
        steamId: seen,
        reason: 'a',
        scope: 'servers',
        serverIds: [first.id],
      })
      await placeBan({
        steamId: unseen,
        reason: 'b',
        scope: 'servers',
        serverIds: [first.id],
      })
      gameBan(second.stub, gameSide)
      await settle(app, second.stub)
      const lifted = await call(
        app,
        owner,
        'POST',
        `/api/bans/${panel.id}/lift`
      )
      expect(lifted.statusCode).toBe(200)

      const list = await call(app, member, 'GET', '/api/bans')
      const byId = new Map(
        (
          list.json() as {
            items: {
              steamId: string
              name: string | null
              bannedByName: string | null
              liftedByName: string | null
            }[]
          }
        ).items.map((item) => {
          return [item.steamId, item]
        })
      )
      expect(byId.get(seen)).toMatchObject({
        name: 'Alex',
        bannedByName: 'admin@example.com',
        liftedByName: 'owner@example.com',
      })
      expect(byId.get(unseen)).toMatchObject({
        name: null,
        bannedByName: 'admin@example.com',
        liftedByName: null,
      })
      expect(byId.get(gameSide)).toMatchObject({
        bannedByName: null,
        liftedByName: null,
      })

      const one = await call(app, member, 'GET', `/api/bans/${panel.id}`)
      expect(one.json()).toMatchObject({
        name: 'Alex',
        bannedByName: 'admin@example.com',
        liftedByName: 'owner@example.com',
      })
    })

    it('gets one ban with its servers and keeps communities apart', async () => {
      const first = await makeServer()
      const created = await placeBan({
        steamId: steam(),
        reason: 'x',
        scope: 'servers',
        serverIds: [first.id],
      })
      const res = await call(app, member, 'GET', `/api/bans/${created.id}`)
      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject({
        id: created.id,
        source: 'panel',
        servers: [{ serverId: first.id, status: 'active', source: 'panel' }],
      })
      expect(res.json()).not.toHaveProperty('failedServerIds')

      const [other] = await app.db
        .insert(organization)
        .values({
          id: randomUUIDv7(),
          name: 'Elsewhere',
          slug: `elsewhere-${randomUUIDv7()}`,
          createdAt: new Date(),
        })
        .returning({ id: organization.id })
      const [theirs] = await app.db
        .insert(ban)
        .values({
          organizationId: other!.id,
          type: 'player',
          steamId: steam(),
          reason: 'theirs',
          scope: 'all',
          source: 'panel',
        })
        .returning()
      const get = await call(app, admin, 'GET', `/api/bans/${theirs!.id}`)
      expect(get.statusCode).toBe(404)
      expect(get.json().code).toBe('BAN_NOT_FOUND')
      const liftTheirs = await call(
        app,
        admin,
        'POST',
        `/api/bans/${theirs!.id}/lift`
      )
      expect(liftTheirs.statusCode).toBe(404)
      const list = await call(app, admin, 'GET', '/api/bans')
      expect(
        (list.json() as { items: { id: string }[] }).items.map((i) => {
          return i.id
        })
      ).not.toContain(theirs!.id)
    })
  })

  describe('roles', () => {
    it('lets a member read but not ban or lift', async () => {
      const steamId = steam()
      const { stub } = await makeServer()
      const created = await placeBan({ steamId, reason: 'x', scope: 'all' })
      stub.sent.length = 0

      expect((await call(app, member, 'GET', '/api/bans')).statusCode).toBe(200)
      expect(
        (await call(app, member, 'GET', `/api/bans/${created.id}`)).statusCode
      ).toBe(200)
      const ban403 = await call(app, member, 'POST', '/api/bans', {
        steamId: steam(),
        reason: 'x',
        scope: 'all',
      })
      expect(ban403.statusCode).toBe(403)
      const lift403 = await call(
        app,
        member,
        'POST',
        `/api/bans/${created.id}/lift`
      )
      expect(lift403.statusCode).toBe(403)
      expect(banCommands(stub)).toEqual([])
      expect((await bansOf(steamId))[0]!.liftedAt).toBeNull()
    })
  })

  describe('server roles', () => {
    let named = 0

    const holding = (...grants: ServerGrant[]) => {
      named += 1
      return asMember(app, `ban-role-${named}`, grants)
    }

    const ban403 = async (cookie: string, body: object) => {
      const res = await call(app, cookie, 'POST', '/api/bans', body)
      expect(res.statusCode).toBe(403)
      expect(res.json().code).toBe('PERMISSION_DENIED')
    }

    it('refuses all servers unless the caller can ban on every one', async () => {
      const first = await makeServer()
      const second = await makeServer()
      const some = await holding(
        { serverId: first.id, role: 'moderator' },
        { serverId: second.id, role: 'viewer' }
      )
      const both = await holding(
        { serverId: first.id, role: 'moderator' },
        { serverId: second.id, role: 'moderator' }
      )
      const everywhere = await holding({ serverId: null, role: 'moderator' })
      const body = (scope: string, serverIds?: string[]) => {
        return { steamId: steam(), reason: 'x', scope, serverIds }
      }

      await ban403(some, body('all'))
      expect(
        (
          await call(
            app,
            some,
            'POST',
            '/api/bans',
            body('servers', [first.id])
          )
        ).statusCode
      ).toBe(201)
      expect(
        (await call(app, both, 'POST', '/api/bans', body('all'))).statusCode
      ).toBe(201)
      expect(
        (await call(app, everywhere, 'POST', '/api/bans', body('all')))
          .statusCode
      ).toBe(201)
    })

    it('refuses a ban on a server where the caller only views', async () => {
      const first = await makeServer()
      const second = await makeServer()
      const some = await holding(
        { serverId: first.id, role: 'moderator' },
        { serverId: second.id, role: 'viewer' }
      )
      const steamId = steam()
      await ban403(some, {
        steamId,
        reason: 'x',
        scope: 'servers',
        serverIds: [first.id, second.id],
      })
      expect(await bansOf(steamId)).toEqual([])
    })

    it('hides bans on servers the caller cannot view', async () => {
      const first = await makeServer()
      const second = await makeServer()
      const onFirst = await placeBan({
        steamId: steam(),
        reason: 'x',
        scope: 'servers',
        serverIds: [first.id],
      })
      const onSecond = await placeBan({
        steamId: steam(),
        reason: 'x',
        scope: 'servers',
        serverIds: [second.id],
      })
      const viewer = await holding({ serverId: first.id, role: 'viewer' })

      const list = await call(app, viewer, 'GET', '/api/bans')
      expect(
        (list.json() as { items: { id: string }[] }).items.map((item) => {
          return item.id
        })
      ).toEqual([onFirst.id])
      expect(
        (await call(app, viewer, 'GET', `/api/bans/${onFirst.id}`)).statusCode
      ).toBe(200)
      const hidden = await call(app, viewer, 'GET', `/api/bans/${onSecond.id}`)
      expect(hidden.statusCode).toBe(404)
      expect(hidden.json().code).toBe('BAN_NOT_FOUND')
    })

    it('refuses a lift when the ban spans a server the caller does not moderate', async () => {
      const first = await makeServer()
      const second = await makeServer()
      const created = await placeBan({
        steamId: steam(),
        reason: 'x',
        scope: 'all',
      })
      const some = await holding(
        { serverId: first.id, role: 'moderator' },
        { serverId: second.id, role: 'viewer' }
      )
      const both = await holding(
        { serverId: first.id, role: 'moderator' },
        { serverId: second.id, role: 'moderator' }
      )
      const url = `/api/bans/${created.id}/lift`

      const refused = await call(app, some, 'POST', url)
      expect(refused.statusCode).toBe(403)
      expect(refused.json().code).toBe('PERMISSION_DENIED')
      expect((await call(app, both, 'POST', url)).statusCode).toBe(200)
    })
  })
})
