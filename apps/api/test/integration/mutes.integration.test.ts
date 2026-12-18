import { and, auditLog, eq, playerMute, server } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { RconError } from 'ormod-rcon'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { createIngest } from '#rcon/ingest/index.js'
import { syncMutes } from '#rcon/mutes.js'
import {
  asMember,
  asUser,
  call,
  settle,
  startApp,
} from '../helpers/integration.js'
import type { StubRcon } from '../helpers/stub-rcon.js'
import { stubFactory } from '../helpers/stub-rcon.js'

interface MuteBody {
  items: { serverId: string; source: string; reason: string | null }[]
}

describe('/api/players/:steamId/mutes', () => {
  let app: FastifyInstance
  let owner = ''
  let admin = ''
  let viewer = ''
  let counter = 0
  let steamCounter = 0
  const stubs = stubFactory()

  const steam = () => {
    steamCounter += 1
    return `7656119800002${String(steamCounter).padStart(4, '0')}`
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
        name: `Mutes ${counter}`,
        host: `mutes${counter}.example.com`,
        port: 27_015,
        password: 'rcon-secret',
      },
    })
    expect(res.statusCode).toBe(201)
    const { id, host } = res.json() as { id: string; host: string }
    const stub = stubs.latest(host)!
    if (options.online ?? true) await goOnline(id, stub)
    return { id, stub }
  }

  const goOnline = async (id: string, stub: StubRcon) => {
    stub.becomeReady()
    await vi.waitFor(() => {
      expect(app.rcon.status(id).state).toBe('online')
      expect(
        stub.sent.some((c) => {
          return c.cmd === 'getmutes'
        })
      ).toBe(true)
    })
    await settle(app, stub)
  }

  const sent = (stub: StubRcon, cmd: string) => {
    return stub.sent.filter((c) => {
      return c.cmd === cmd
    })
  }

  const open = (steamId: string) => {
    return app.db
      .select()
      .from(playerMute)
      .where(eq(playerMute.steamId, steamId))
      .orderBy(playerMute.mutedAt)
  }

  const mute = (steamId: string, body: object = {}, cookie = admin) => {
    return call(app, cookie, 'POST', `/api/players/${steamId}/mutes`, body)
  }

  const unmute = (steamId: string, body: object = {}, cookie = admin) => {
    return call(app, cookie, 'POST', `/api/players/${steamId}/mutes/lift`, body)
  }

  beforeAll(async () => {
    app = (await startApp({}, { createRcon: stubs.createRcon })).app
    owner = await asUser(app, 'owner')
    admin = await asUser(app, 'admin')
    viewer = await asMember(app, 'viewer', [{ serverId: null, role: 'viewer' }])
  })

  beforeEach(async () => {
    const rows = await app.db.select({ id: server.id }).from(server)
    for (const row of rows) app.rcon.remove(row.id)
    await app.db.delete(server)
  })

  afterAll(async () => {
    await app?.close()
  })

  it('mutes on the listed online server and stores a panel row', async () => {
    const steamId = steam()
    const first = await makeServer()
    const second = await makeServer()

    const res = await mute(steamId, { serverIds: [first.id], reason: 'spam' })
    expect(res.statusCode).toBe(200)
    expect((res.json() as MuteBody).items).toMatchObject([
      { serverId: first.id, source: 'panel', reason: 'spam' },
    ])
    expect(sent(first.stub, 'mute')).toEqual([
      { cmd: 'mute', data: { steamId } },
    ])
    expect(sent(second.stub, 'mute')).toHaveLength(0)

    const listed = await call(
      app,
      viewer,
      'GET',
      `/api/players/${steamId}/mutes`
    )
    expect(listed.statusCode).toBe(200)
    expect((listed.json() as MuteBody).items).toHaveLength(1)
  })

  it('stores rows for offline servers and sends only to online ones', async () => {
    const steamId = steam()
    const online = await makeServer()
    const offline = await makeServer({ online: false })

    const res = await mute(steamId)
    expect(res.statusCode).toBe(200)
    expect(
      (res.json() as MuteBody).items
        .map((row) => {
          return row.serverId
        })
        .sort()
    ).toEqual([online.id, offline.id].sort())
    expect(sent(online.stub, 'mute')).toHaveLength(1)
    expect(sent(offline.stub, 'mute')).toHaveLength(0)
  })

  it('ignores an already muted answer from the game', async () => {
    const steamId = steam()
    const only = await makeServer()
    only.stub.handlers.set('mute', () => {
      throw new RconError('INVALID_ARGS', `Player ${steamId} Is Already Muted`)
    })

    const res = await mute(steamId)
    expect(res.statusCode).toBe(200)
    expect(await open(steamId)).toHaveLength(1)
  })

  it('unmutes, closing the row and sending unmute', async () => {
    const steamId = steam()
    const only = await makeServer()
    await mute(steamId)

    const res = await unmute(steamId)
    expect(res.statusCode).toBe(200)
    expect((res.json() as MuteBody).items).toHaveLength(0)
    expect(sent(only.stub, 'unmute')).toEqual([
      { cmd: 'unmute', data: { steamId } },
    ])
    const [row] = await open(steamId)
    expect(row).toMatchObject({ unmutedAt: expect.any(Date) })
    expect(row!.unmutedByUserId).not.toBeNull()
  })

  it('ignores a not muted answer on unmute', async () => {
    const steamId = steam()
    const only = await makeServer()
    only.stub.handlers.set('unmute', () => {
      throw new RconError('PLAYER_NOT_FOUND', `Player ${steamId} Is Not Muted`)
    })
    expect((await unmute(steamId)).statusCode).toBe(200)
  })

  it('keeps a member without operate from muting', async () => {
    const steamId = steam()
    const only = await makeServer()
    const res = await mute(steamId, { serverIds: [only.id] }, viewer)
    expect(res.statusCode).toBe(403)
    expect(await open(steamId)).toHaveLength(0)
  })

  it('rejects a listed server the member cannot operate and narrows an omitted list', async () => {
    const steamId = steam()
    const first = await makeServer()
    const second = await makeServer()
    const moderator = await asMember(app, 'mute-moderator', [
      { serverId: first.id, role: 'moderator' },
    ])

    const denied = await mute(steamId, { serverIds: [second.id] }, moderator)
    expect(denied.statusCode).toBe(403)

    const res = await mute(steamId, {}, moderator)
    expect(res.statusCode).toBe(200)
    expect((res.json() as MuteBody).items).toMatchObject([
      { serverId: first.id },
    ])
    expect(sent(second.stub, 'mute')).toHaveLength(0)
  })

  it('records player.mute and player.unmute in the audit log', async () => {
    const steamId = steam()
    await makeServer()
    await mute(steamId)
    await unmute(steamId)
    for (const action of ['player.mute', 'player.unmute']) {
      await vi.waitFor(async () => {
        const [row] = await app.db
          .select()
          .from(auditLog)
          .where(and(eq(auditLog.action, action), eq(auditLog.target, steamId)))
        expect(row).toMatchObject({ channel: 'web' })
      })
    }
  })

  it('reapplies panel mutes on ready and records a game mute', async () => {
    const steamId = steam()
    const gameOnly = steam()
    const only = await makeServer()
    await mute(steamId)
    only.stub.sent.length = 0
    only.stub.handlers.set('getmutes', () => {
      return { mutes: [steamId, gameOnly] }
    })

    only.stub.becomeReady()
    await vi.waitFor(async () => {
      expect(sent(only.stub, 'mute')).toEqual([
        { cmd: 'mute', data: { steamId } },
      ])
      expect(await open(gameOnly)).toMatchObject([
        { serverId: only.id, source: 'game', reason: null },
      ])
    })
    expect((await open(steamId))[0]!.unmutedAt).toBeNull()
  })

  it('turns an open game mute into a panel mute', async () => {
    const steamId = steam()
    const only = await makeServer()
    await app.db
      .insert(playerMute)
      .values({ serverId: only.id, steamId, source: 'game' })
    await mute(steamId, { reason: 'spam' })
    expect(await open(steamId)).toMatchObject([
      { source: 'panel', reason: 'spam', unmutedAt: null },
    ])
  })

  it('retries a failed reapply before it reconciles', async () => {
    const steamId = steam()
    const only = await makeServer()
    await mute(steamId)
    const [row] = await app.db.select().from(server)
    const ctx = {
      serverId: row!.id,
      organizationId: row!.organizationId,
      rcon: only.stub,
    }
    const ingest = createIngest({
      db: app.db,
      redis: app.redis,
      log: app.log,
      live: app.live,
    })
    // the game restarted and lost the mute, and the first resend times out
    only.stub.handlers.set('getmutes', () => {
      return { mutes: [] }
    })
    only.stub.handlers.set('mute', () => {
      throw new RconError('TIMEOUT', 'timed out')
    })
    await ingest.onReady(ctx)
    expect((await open(steamId))[0]!.unmutedAt).toBeNull()

    only.stub.handlers.set('mute', () => {
      return undefined
    })
    only.stub.sent.length = 0
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(Date.now() + 301_000)
      await ingest.onInfo(ctx, { uptimeMs: 1 } as never)
    } finally {
      vi.useRealTimers()
    }
    expect(sent(only.stub, 'mute')).toEqual([
      { cmd: 'mute', data: { steamId } },
    ])
    expect((await open(steamId))[0]!.unmutedAt).toBeNull()
  })

  describe('an unmute made while the server is offline', () => {
    const gameMutes = (stub: StubRcon, held: Set<string>) => {
      stub.handlers.set('getmutes', () => {
        return { mutes: [...held] }
      })
      stub.handlers.set('unmute', (data) => {
        held.delete((data as { steamId: string }).steamId)
      })
    }

    const offlineUnmute = async (steamId: string) => {
      const only = await makeServer({ online: false })
      await mute(steamId)
      await unmute(steamId)
      expect(await open(steamId)).toMatchObject([
        { unmutedAt: expect.any(Date), unmutePending: true },
      ])
      return only
    }

    it('is sent before getmutes on the next ready and reopens nothing', async () => {
      const steamId = steam()
      const only = await offlineUnmute(steamId)
      const held = new Set([steamId])
      gameMutes(only.stub, held)

      await goOnline(only.id, only.stub)

      const cmds = only.stub.sent.map((c) => {
        return c.cmd
      })
      expect(cmds.indexOf('unmute')).toBeGreaterThanOrEqual(0)
      expect(cmds.indexOf('unmute')).toBeLessThan(cmds.indexOf('getmutes'))
      expect(await open(steamId)).toMatchObject([
        { unmutePending: false, unmutedAt: expect.any(Date) },
      ])
    })

    it('sends nothing and clears the marker when the player was muted again', async () => {
      const steamId = steam()
      const only = await offlineUnmute(steamId)
      await mute(steamId)
      gameMutes(only.stub, new Set([steamId]))

      await goOnline(only.id, only.stub)

      expect(sent(only.stub, 'unmute')).toHaveLength(0)
      const rows = await open(steamId)
      expect(
        rows.map((row) => {
          return row.unmutePending
        })
      ).toEqual([false, false])
      expect(rows[1]!.unmutedAt).toBeNull()
    })

    it('keeps the marker and opens no game row when the send fails', async () => {
      const steamId = steam()
      const only = await offlineUnmute(steamId)
      gameMutes(only.stub, new Set([steamId]))
      only.stub.handlers.set('unmute', () => {
        throw new RconError('TIMEOUT', 'timed out')
      })

      only.stub.becomeReady()
      await vi.waitFor(() => {
        expect(sent(only.stub, 'unmute').length).toBeGreaterThan(0)
      })

      expect(sent(only.stub, 'getmutes')).toHaveLength(0)
      expect(await open(steamId)).toMatchObject([{ unmutePending: true }])
    })
  })

  it('closes a row whose player the game no longer lists', async () => {
    const steamId = steam()
    const only = await makeServer()
    await app.db.insert(playerMute).values({
      serverId: only.id,
      steamId,
      source: 'game',
      mutedAt: new Date(Date.now() - 60_000),
    })
    only.stub.handlers.set('getmutes', () => {
      return { mutes: [] }
    })

    const [row] = await app.db.select().from(server)
    await syncMutes(
      app.db,
      {
        serverId: row!.id,
        organizationId: row!.organizationId,
        rcon: only.stub,
      },
      { reapply: false }
    )
    expect((await open(steamId))[0]!.unmutedAt).not.toBeNull()
  })
})
