import { randomUUIDv7 } from 'node:crypto'
import {
  and,
  auditLog,
  ban,
  banServer,
  eq,
  inArray,
  organization,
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
  createAccount,
  signIn as signInAs,
  startApp,
} from '../helpers/integration.js'
import type { StubRcon } from '../helpers/stub-rcon.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const PASSWORD = 'bans-test-password'

type Method = 'GET' | 'POST'

describe('panel ban list', () => {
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

  const asUser = async (role: string) => {
    const email = `${role}@example.com`
    await createAccount(app, { email, password: PASSWORD, role })
    const { res, cookie } = await signInAs(app, email, PASSWORD)
    expect(res.statusCode).toBe(200)
    return cookie
  }

  const go = (
    cookie: string,
    method: Method,
    path: string,
    payload?: object
  ) => {
    return app.inject({
      method,
      url: `/api/bans${path}`,
      headers: { cookie },
      payload,
    })
  }

  const makeServer = async (
    options: {
      online?: boolean
      bans?: { steamId: string; reason: string }[]
    } = {}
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
      return { bans: options.bans ?? [] }
    })
    if (options.online ?? true) await goOnline(id, stub)
    return { id, stub }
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
  }

  const otherOrgServer = async (): Promise<StubRcon> => {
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
    return stub
  }

  const sentTo = (stub: StubRcon, cmd: string, steamId: string) => {
    return stub.sent.filter((c) => {
      return (
        c.cmd === cmd && (c.data as { steamId: string }).steamId === steamId
      )
    })
  }

  const bansOf = (steamId: string) => {
    return app.db.select().from(ban).where(eq(ban.steamId, steamId))
  }

  const rowsOf = async (banId: string) => {
    const rows = await app.db
      .select()
      .from(banServer)
      .where(eq(banServer.banId, banId))
    return rows
      .map((row) => {
        return row.serverId
      })
      .sort()
  }

  const placeBan = async (body: object) => {
    const res = await go(admin, 'POST', '', body)
    expect(res.statusCode).toBe(201)
    return res.json() as { id: string; serverIds: string[] }
  }

  const gameBan = (stub: StubRcon, steamId: string, reason = 'cheating') => {
    stub.gameEvent({ name: 'player.ban', steamId, reason }, randomUUIDv7())
  }

  beforeAll(async () => {
    app = (await startApp({}, { createRcon: stubs.createRcon })).app
    owner = await asUser('owner')
    admin = await asUser('admin')
    member = await asUser('member')
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
  })

  beforeEach(async () => {
    await app.db.delete(ban)
  })

  afterAll(async () => {
    await app?.close()
  })

  describe('creating', () => {
    it('sends ban to the online servers of the community only', async () => {
      const steamId = steam()
      const first = await makeServer()
      const second = await makeServer()
      const offline = await makeServer({ online: false })
      const theirs = await otherOrgServer()

      const created = await placeBan({
        steamId,
        reason: 'griefing',
        scope: 'all',
      })
      expect(created.serverIds).toEqual([])

      for (const { stub } of [first, second]) {
        expect(sentTo(stub, 'ban', steamId)).toEqual([
          { cmd: 'ban', data: { steamId, reason: 'griefing' } },
        ])
        expect(sentTo(stub, 'kick', steamId)).toHaveLength(0)
      }
      expect(sentTo(offline.stub, 'ban', steamId)).toHaveLength(0)
      expect(sentTo(theirs, 'ban', steamId)).toHaveLength(0)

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

    it('hands a ban to a server that was offline when it comes online', async () => {
      const steamId = steam()
      const offline = await makeServer({ online: false })
      await placeBan({ steamId, reason: 'griefing', scope: 'all' })
      await goOnline(offline.id, offline.stub)
      await vi.waitFor(() => {
        expect(sentTo(offline.stub, 'ban', steamId)).toHaveLength(1)
      })
    })

    it('sends ban only to the listed servers', async () => {
      const steamId = steam()
      const first = await makeServer()
      const second = await makeServer()

      const created = await placeBan({
        steamId,
        reason: 'griefing',
        scope: 'servers',
        serverIds: [first.id],
      })
      expect(created.serverIds).toEqual([first.id])
      expect(sentTo(first.stub, 'ban', steamId)).toHaveLength(1)
      expect(sentTo(second.stub, 'ban', steamId)).toHaveLength(0)
      expect(await rowsOf(created.id)).toEqual([first.id])
    })

    it('still succeeds when a server rejects the send', async () => {
      const steamId = steam()
      const { stub } = await makeServer()
      stub.handlers.set('ban', () => {
        throw new Error('socket closed')
      })
      const created = await placeBan({
        steamId,
        reason: 'griefing',
        scope: 'all',
      })
      expect(await bansOf(steamId)).toHaveLength(1)
      expect(created.id).toBeTruthy()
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
      ]
      for (const body of bad) {
        const res = await go(admin, 'POST', '', body)
        expect(res.statusCode, JSON.stringify(body)).toBe(400)
      }
      expect(await bansOf(steamId)).toHaveLength(0)
    })

    it('answers 404 for a server of another community', async () => {
      const steamId = steam()
      await otherOrgServer()
      const theirs = await app.db
        .select()
        .from(server)
        .where(inArray(server.name, ['Theirs']))
      const res = await go(admin, 'POST', '', {
        steamId,
        reason: 'x',
        scope: 'servers',
        serverIds: [theirs[0]!.id],
      })
      expect(res.statusCode).toBe(404)
      expect(res.json().code).toBe('SERVER_NOT_FOUND')
      expect(await bansOf(steamId)).toHaveLength(0)
    })
  })

  describe('lifting', () => {
    it('sends unban, except where another active ban still covers', async () => {
      const steamId = steam()
      const first = await makeServer()
      const second = await makeServer()
      const wide = await placeBan({ steamId, reason: 'wide', scope: 'all' })
      const narrow = await placeBan({
        steamId,
        reason: 'narrow',
        scope: 'servers',
        serverIds: [first.id],
      })

      const res = await go(admin, 'POST', `/${wide.id}/lift`, {
        reason: 'appealed',
      })
      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject({
        id: wide.id,
        liftReason: 'appealed',
      })
      expect(res.json().liftedAt).toEqual(expect.any(String))
      expect(res.json().liftedByUserId).toEqual(expect.any(String))
      expect(sentTo(first.stub, 'unban', steamId)).toHaveLength(0)
      expect(sentTo(second.stub, 'unban', steamId)).toEqual([
        { cmd: 'unban', data: { steamId } },
      ])

      await go(admin, 'POST', `/${narrow.id}/lift`)
      expect(sentTo(first.stub, 'unban', steamId)).toHaveLength(1)

      await vi.waitFor(async () => {
        const [row] = await app.db
          .select()
          .from(auditLog)
          .where(
            and(eq(auditLog.action, 'ban.lift'), eq(auditLog.target, wide.id))
          )
        expect(row).toMatchObject({ targetLabel: steamId, channel: 'web' })
      })
    })

    it('answers 409 for a ban that is already lifted and 404 for an unknown one', async () => {
      const created = await placeBan({
        steamId: steam(),
        reason: 'x',
        scope: 'all',
      })
      expect((await go(admin, 'POST', `/${created.id}/lift`)).statusCode).toBe(
        200
      )
      const again = await go(admin, 'POST', `/${created.id}/lift`)
      expect(again.statusCode).toBe(409)
      expect(again.json().code).toBe('BAN_ALREADY_LIFTED')
      const missing = await go(admin, 'POST', `/${randomUUIDv7()}/lift`)
      expect(missing.statusCode).toBe(404)
      expect(missing.json().code).toBe('BAN_NOT_FOUND')
    })
  })

  describe('ban sync on ready', () => {
    it('unbans, pushes missing bans and imports the rest', async () => {
      const lifted = steam()
      const missing = steam()
      const known = steam()
      const unknown = steam()
      const shared = steam()
      const first = await makeServer({ online: false })
      const second = await makeServer({ online: false })

      const liftedBan = await placeBan({
        steamId: lifted,
        reason: 'old',
        scope: 'all',
      })
      await go(admin, 'POST', `/${liftedBan.id}/lift`)
      await placeBan({ steamId: missing, reason: 'new', scope: 'all' })
      await placeBan({ steamId: known, reason: 'known', scope: 'all' })

      first.stub.handlers.set('getbans', () => {
        return {
          bans: [
            { steamId: lifted, reason: 'old' },
            { steamId: known, reason: 'known' },
            { steamId: unknown, reason: 'in game' },
            { steamId: shared, reason: 'in game' },
          ],
        }
      })
      second.stub.handlers.set('getbans', () => {
        return {
          bans: [{ steamId: shared, reason: 'in game' }],
        }
      })
      await goOnline(first.id, first.stub)
      await goOnline(second.id, second.stub)

      await vi.waitFor(async () => {
        expect(sentTo(first.stub, 'unban', lifted)).toHaveLength(1)
        expect(sentTo(first.stub, 'ban', missing)).toEqual([
          { cmd: 'ban', data: { steamId: missing, reason: 'new' } },
        ])
        expect(await bansOf(shared)).toHaveLength(1)
        const [merged] = await bansOf(shared)
        expect(await rowsOf(merged!.id)).toEqual([first.id, second.id].sort())
      })
      // the game already has it, and the panel already has it
      expect(sentTo(first.stub, 'ban', known)).toHaveLength(0)
      expect(sentTo(first.stub, 'unban', known)).toHaveLength(0)
      expect(await bansOf(known)).toHaveLength(1)
      expect(sentTo(first.stub, 'ban', unknown)).toHaveLength(0)
      expect(sentTo(first.stub, 'ban', shared)).toHaveLength(0)

      const [imported] = await bansOf(unknown)
      expect(imported).toMatchObject({
        source: 'game',
        scope: 'servers',
        reason: 'in game',
        type: 'player',
        createdByUserId: null,
      })
      expect(await rowsOf(imported!.id)).toEqual([first.id])
      // a lifted ban stays lifted and is not imported again
      const liftedRows = await bansOf(lifted)
      expect(liftedRows).toHaveLength(1)
      expect(liftedRows[0]!.liftedAt).not.toBeNull()
    })

    it('drops a game ban the game no longer lists, keeping other servers', async () => {
      const steamId = steam()
      const first = await makeServer()
      const second = await makeServer()
      gameBan(first.stub, steamId)
      gameBan(second.stub, steamId)
      await vi.waitFor(async () => {
        const [row] = await bansOf(steamId)
        expect(await rowsOf(row!.id)).toHaveLength(2)
      })
      const [row] = await bansOf(steamId)

      first.stub.becomeReady()
      await vi.waitFor(async () => {
        expect(await rowsOf(row!.id)).toEqual([second.id])
      })
      expect((await bansOf(steamId))[0]!.liftedAt).toBeNull()
    })
  })

  describe('game events', () => {
    it('sends ban again when a banned player joins', async () => {
      const steamId = steam()
      const clean = steam()
      const { stub } = await makeServer()
      await placeBan({ steamId, reason: 'griefing', scope: 'all' })
      stub.sent.length = 0

      const join = (id: string) => {
        stub.gameEvent(
          {
            name: 'player.join',
            steamId: id,
            displayName: 'Alex',
            ip: '1.2.3.4',
          },
          randomUUIDv7()
        )
      }
      join(clean)
      join(steamId)
      await vi.waitFor(() => {
        expect(sentTo(stub, 'ban', steamId)).toEqual([
          { cmd: 'ban', data: { steamId, reason: 'griefing' } },
        ])
      })
      expect(sentTo(stub, 'ban', clean)).toHaveLength(0)
    })

    it('does not join-check a server the ban does not cover', async () => {
      const steamId = steam()
      const covered = await makeServer()
      const other = await makeServer()
      await placeBan({
        steamId,
        reason: 'x',
        scope: 'servers',
        serverIds: [covered.id],
      })
      other.stub.gameEvent(
        { name: 'player.join', steamId, displayName: 'Alex', ip: '1.2.3.4' },
        randomUUIDv7()
      )
      await new Promise((resolve) => {
        return setTimeout(resolve, 150)
      })
      expect(sentTo(other.stub, 'ban', steamId)).toHaveLength(0)
    })

    it('changes nothing for the echo of a panel ban', async () => {
      const steamId = steam()
      const { stub } = await makeServer()
      await placeBan({ steamId, reason: 'griefing', scope: 'all' })
      gameBan(stub, steamId, 'griefing')
      await new Promise((resolve) => {
        return setTimeout(resolve, 150)
      })
      expect(await bansOf(steamId)).toHaveLength(1)
    })

    it('imports an in-game ban and merges it across servers', async () => {
      const steamId = steam()
      const first = await makeServer()
      const second = await makeServer()
      gameBan(first.stub, steamId)
      await vi.waitFor(async () => {
        expect(await bansOf(steamId)).toHaveLength(1)
      })
      gameBan(second.stub, steamId)
      await vi.waitFor(async () => {
        const [row] = await bansOf(steamId)
        expect(await rowsOf(row!.id)).toEqual([first.id, second.id].sort())
      })
      const rows = await bansOf(steamId)
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({ source: 'game', scope: 'servers' })
    })

    it('drops one server on an in-game unban and lifts on the last', async () => {
      const steamId = steam()
      const first = await makeServer()
      const second = await makeServer()
      gameBan(first.stub, steamId)
      gameBan(second.stub, steamId)
      await vi.waitFor(async () => {
        const [row] = await bansOf(steamId)
        expect(await rowsOf(row!.id)).toHaveLength(2)
      })
      const [row] = await bansOf(steamId)

      first.stub.gameEvent(
        { name: 'player.unban', steamId, reason: 'unbanned' },
        randomUUIDv7()
      )
      await vi.waitFor(async () => {
        expect(await rowsOf(row!.id)).toEqual([second.id])
      })
      expect((await bansOf(steamId))[0]!.liftedAt).toBeNull()

      second.stub.gameEvent(
        { name: 'player.unban', steamId, reason: 'unbanned' },
        randomUUIDv7()
      )
      await vi.waitFor(async () => {
        expect((await bansOf(steamId))[0]!.liftedAt).not.toBeNull()
      })
      expect((await bansOf(steamId))[0]).toMatchObject({
        liftReason: 'unbanned in game',
        liftedByUserId: null,
      })
    })

    it('keeps a panel ban when the game unbans the player', async () => {
      const steamId = steam()
      const { stub } = await makeServer()
      await placeBan({ steamId, reason: 'griefing', scope: 'all' })
      stub.gameEvent(
        { name: 'player.unban', steamId, reason: 'unbanned' },
        randomUUIDv7()
      )
      await new Promise((resolve) => {
        return setTimeout(resolve, 150)
      })
      expect((await bansOf(steamId))[0]!.liftedAt).toBeNull()
    })
  })

  describe('reading', () => {
    it('lists with filters and returns server ids', async () => {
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
      await vi.waitFor(async () => {
        expect(await bansOf(three)).toHaveLength(1)
      })
      await go(admin, 'POST', `/${panel.id}/lift`)

      const list = async (query: string) => {
        const res = await go(member, 'GET', query)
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
      // scope all covers every server, so only the lifted one drops out
      expect((await list(`?serverId=${first.id}&active=true`)).sort()).toEqual([
        two,
      ])
      expect(await list(`?serverId=${second.id}&active=true`)).toEqual([three])
      expect(await list('?limit=1')).toHaveLength(1)
    })

    it('gets one ban with its server ids and keeps communities apart', async () => {
      const first = await makeServer()
      const created = await placeBan({
        steamId: steam(),
        reason: 'x',
        scope: 'servers',
        serverIds: [first.id],
      })
      const res = await go(member, 'GET', `/${created.id}`)
      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject({
        id: created.id,
        serverIds: [first.id],
        source: 'panel',
      })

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
      const get = await go(admin, 'GET', `/${theirs!.id}`)
      expect(get.statusCode).toBe(404)
      expect(get.json().code).toBe('BAN_NOT_FOUND')
      const lift = await go(admin, 'POST', `/${theirs!.id}/lift`)
      expect(lift.statusCode).toBe(404)
      const list = await go(admin, 'GET', '')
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

      expect((await go(member, 'GET', '')).statusCode).toBe(200)
      expect((await go(member, 'GET', `/${created.id}`)).statusCode).toBe(200)
      const ban403 = await go(member, 'POST', '', {
        steamId: steam(),
        reason: 'x',
        scope: 'all',
      })
      expect(ban403.statusCode).toBe(403)
      const lift403 = await go(member, 'POST', `/${created.id}/lift`)
      expect(lift403.statusCode).toBe(403)
      expect(
        stub.sent.filter((c) => {
          return c.cmd === 'ban' || c.cmd === 'unban'
        })
      ).toEqual([])
      expect((await bansOf(steamId))[0]!.liftedAt).toBeNull()
    })
  })
})
