import { randomUUIDv7 } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import {
  and,
  anticheatAlert,
  chatMessage,
  eq,
  gameAudit,
  organization,
  player,
  playerDeath,
  playerSession,
  server,
  serverState,
} from '@ormod/database'
import { createRedisClient } from '@ormod/redis'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { LiveRecord } from '#rcon/live.js'
import {
  bootApp,
  setAppEnv,
  settle,
  startContainers,
} from '../helpers/integration.js'
import type { StubRcon } from '../helpers/stub-rcon.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const STEAM = '76561198000000001'
const OTHER = '76561198000000002'
const LOCATION = { x: 1, y: 2, z: 3 }

const INFO = {
  serverName: 'Brazen',
  version: '1.0.0',
  maxPlayers: 32,
  players: 5,
  connections: 6,
  uptimeMs: 100_000,
  fps: 59,
  frameMs: 16.5,
  frameMaxMs: 40,
  memory: 1000,
  monoHeap: 500,
  totalAllocated: 400,
  gcCount: 7,
  entities: 1200,
  networkObjects: 300,
  robots: 4,
  vehicles: 2,
  day: 3,
  weather: 'clear',
}

describe('rcon ingest', () => {
  let app: FastifyInstance
  let redis: ReturnType<typeof createRedisClient>
  let organizationId = ''
  let counter = 0
  const stubs = stubFactory()
  const records: LiveRecord[] = []

  const makeServer = async (): Promise<{ id: string; stub: StubRcon }> => {
    counter += 1
    const id = randomUUIDv7()
    const [row] = await app.db
      .insert(server)
      .values({
        id,
        organizationId,
        name: `Ingest ${counter}`,
        host: `ingest${counter}.example.com`,
        port: 27_015,
        password: app.encrypter.encrypt('secret', id),
        enabled: false,
      })
      .returning()
    await app.rcon.create({ ...row!, enabled: true })
    const stub = stubs.latest(`ingest${counter}.example.com`)!
    stub.handlers.set('serverinfo', () => {
      return INFO
    })
    stub.handlers.set('getplayers', () => {
      return { players: [] }
    })
    return { id, stub }
  }
  const sessions = (serverId: string) => {
    return app.db
      .select()
      .from(playerSession)
      .where(eq(playerSession.serverId, serverId))
      .orderBy(playerSession.joinedAt)
  }
  const audits = (serverId: string) => {
    return app.db
      .select()
      .from(gameAudit)
      .where(eq(gameAudit.serverId, serverId))
  }
  const recordsOf = (serverId: string, topic: LiveRecord['topic']) => {
    return records.filter((r) => {
      return r.serverId === serverId && r.topic === topic
    })
  }
  const join = (
    stub: StubRcon,
    id: string,
    steamId = STEAM,
    ownerSteamId = ''
  ) => {
    stub.gameEvent(
      {
        name: 'player.join',
        steamId,
        displayName: 'Alex',
        ip: '1.2.3.4',
        ownerSteamId,
      },
      id
    )
  }

  beforeAll(async () => {
    const containers = await startContainers()
    setAppEnv({
      DATABASE_URL: containers.databaseUrl,
      REDIS_URL: containers.redisUrl,
    })
    redis = createRedisClient(containers.redisUrl)
    app = await bootApp({ createRcon: stubs.createRcon, infoIntervalMs: 40 })
    app.live.on('record', (record) => {
      return records.push(record)
    })
    organizationId = randomUUIDv7()
    await app.db.insert(organization).values({
      id: organizationId,
      name: 'Ingest',
      slug: 'ingest',
      createdAt: new Date(),
    })
  })

  afterAll(async () => {
    await app.close()
    await redis.close()
  })

  it('writes a chat message and publishes it once for a repeated id', async () => {
    const { id, stub } = await makeServer()
    const event = {
      name: 'player.chat',
      steamId: STEAM,
      displayName: 'Alex',
      channel: 'global',
      message: 'hello',
    }
    stub.gameEvent(event, 'chat-1')
    stub.gameEvent(event, 'chat-1')
    await settle(app, stub)

    const rows = await app.db
      .select()
      .from(chatMessage)
      .where(eq(chatMessage.serverId, id))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      eventId: 'chat-1',
      steamId: STEAM,
      name: 'Alex',
      channel: 'global',
      message: 'hello',
    })
    expect(recordsOf(id, 'chat')).toHaveLength(1)
  })

  it('writes deaths and anticheat alerts', async () => {
    const { id, stub } = await makeServer()
    stub.gameEvent(
      {
        name: 'player.death',
        steamId: STEAM,
        location: LOCATION,
        cause: 'gunshot',
        killerSteamId: OTHER,
        killerName: 'Bo',
        killer: 'player',
        weapon: 'rifle',
        distance: 42.5,
        headshot: true,
      },
      'death-1'
    )
    stub.gameEvent(
      {
        name: 'anticheat.alert',
        steamId: STEAM,
        violation: 'speed',
        location: LOCATION,
      },
      'alert-1'
    )
    await vi.waitFor(async () => {
      const [death] = await app.db
        .select()
        .from(playerDeath)
        .where(eq(playerDeath.serverId, id))
      expect(death).toMatchObject({
        steamId: STEAM,
        killerSteamId: OTHER,
        killerName: 'Bo',
        killer: 'player',
        weapon: 'rifle',
        cause: 'gunshot',
        distance: 42.5,
        headshot: true,
        x: 1,
        y: 2,
        z: 3,
      })
      const [alert] = await app.db
        .select()
        .from(anticheatAlert)
        .where(eq(anticheatAlert.serverId, id))
      expect(alert).toMatchObject({ violation: 'speed', x: 1, y: 2, z: 3 })
      expect(recordsOf(id, 'death')).toHaveLength(1)
      expect(recordsOf(id, 'anticheat')).toHaveLength(1)
    })
  })

  it('writes admin events to game_audit with their fields', async () => {
    const { id, stub } = await makeServer()
    stub.gameEvent({ name: 'player.kick', steamId: STEAM, reason: 'afk' }, 'a1')
    stub.gameEvent(
      { name: 'player.ban', steamId: STEAM, reason: 'cheat' },
      'a2'
    )
    stub.gameEvent({ name: 'player.unban', steamId: STEAM, reason: 'ok' }, 'a3')
    stub.gameEvent(
      { name: 'player.permission.change', steamId: STEAM, permission: 'admin' },
      'a4'
    )
    stub.gameEvent(
      { name: 'server.setting.change', setting: 'PvP', value: 'true' },
      'a5'
    )
    stub.gameEvent(
      { name: 'server.command.executed', steamId: STEAM, command: 'day' },
      'a6'
    )
    await vi.waitFor(async () => {
      const byEvent = Object.fromEntries(
        (await audits(id)).map((row) => {
          return [row.eventId, row]
        })
      )
      expect(byEvent.a1).toMatchObject({
        kind: 'kick',
        steamId: STEAM,
        reason: 'afk',
      })
      expect(byEvent.a2).toMatchObject({ kind: 'ban', reason: 'cheat' })
      expect(byEvent.a3).toMatchObject({ kind: 'unban', reason: 'ok' })
      expect(byEvent.a4).toMatchObject({
        kind: 'permission_change',
        permission: 'admin',
      })
      expect(byEvent.a5).toMatchObject({
        kind: 'setting_change',
        setting: 'PvP',
        value: 'true',
      })
      expect(byEvent.a6).toMatchObject({
        kind: 'command_executed',
        steamId: STEAM,
        command: 'day',
      })
      expect(recordsOf(id, 'game_audit')).toHaveLength(6)
    })
  })

  it('opens a session on join and closes it on leave', async () => {
    const { id, stub } = await makeServer()
    join(stub, 'join-1')
    join(stub, 'join-1')
    await settle(app, stub)
    expect(recordsOf(id, 'session')).toHaveLength(1)
    expect(await sessions(id)).toHaveLength(1)

    stub.gameEvent(
      {
        name: 'player.leave',
        steamId: STEAM,
        displayName: 'Alex',
        reason: 'timeout',
      },
      'leave-1'
    )
    await vi.waitFor(async () => {
      const [session] = await sessions(id)
      expect(session).toMatchObject({
        eventId: 'join-1',
        name: 'Alex',
        ip: '1.2.3.4',
        leaveReason: 'timeout',
        inferred: false,
      })
      expect(session?.leftAt).toBeInstanceOf(Date)
      const [row] = await app.db
        .select()
        .from(player)
        .where(
          and(
            eq(player.organizationId, organizationId),
            eq(player.steamId, STEAM)
          )
        )
      expect(row?.name).toBe('Alex')
      expect(row?.lastSeenAt.getTime()).toBeGreaterThanOrEqual(
        row!.firstSeenAt.getTime()
      )
    })
  })

  it('stores the family share owner and nulls an empty one', async () => {
    const { id, stub } = await makeServer()
    join(stub, 'join-own', STEAM, OTHER)
    join(stub, 'join-solo', OTHER)
    await settle(app, stub)
    const rows = await sessions(id)
    expect(
      rows.find((row) => {
        return row.steamId === STEAM
      })?.ownerSteamId
    ).toBe(OTHER)
    expect(
      rows.find((row) => {
        return row.steamId === OTHER
      })?.ownerSteamId
    ).toBeNull()
  })

  it('ignores a leave with no open session', async () => {
    const { id, stub } = await makeServer()
    stub.gameEvent(
      {
        name: 'player.leave',
        steamId: STEAM,
        displayName: 'Alex',
        reason: 'kicked',
      },
      'leave-2'
    )
    await settle(app, stub)
    expect(await sessions(id)).toHaveLength(0)
    expect(recordsOf(id, 'session')).toHaveLength(0)
  })

  it('closes a session left open by a missed leave as inferred', async () => {
    const { id, stub } = await makeServer()
    join(stub, 'join-a')
    join(stub, 'join-b')
    await vi.waitFor(async () => {
      const rows = await sessions(id)
      expect(rows).toHaveLength(2)
      expect(rows[0]).toMatchObject({ eventId: 'join-a', inferred: true })
      expect(rows[0]?.leftAt).toBeInstanceOf(Date)
      expect(rows[1]).toMatchObject({ eventId: 'join-b', leftAt: null })
    })
  })

  it('reconciles sessions from getplayers on ready', async () => {
    const { id, stub } = await makeServer()
    join(stub, 'join-gone', OTHER)
    await vi.waitFor(async () => {
      expect(await sessions(id)).toHaveLength(1)
    })
    stub.handlers.set('getplayers', () => {
      return {
        players: [
          {
            steamId: STEAM,
            displayName: 'Alex',
            ip: '5.6.7.8',
            location: LOCATION,
            ready: true,
          },
        ],
      }
    })
    stub.becomeReady()
    await vi.waitFor(async () => {
      expect(await sessions(id)).toHaveLength(2)
    })

    const bySteam = Object.fromEntries(
      (await sessions(id)).map((row) => {
        return [row.steamId, row]
      })
    )
    expect(bySteam[STEAM]).toMatchObject({
      eventId: null,
      ip: '5.6.7.8',
      inferred: true,
      leftAt: null,
    })
    expect(bySteam[OTHER]?.inferred).toBe(true)
    expect(bySteam[OTHER]?.leftAt).toBeInstanceOf(Date)
  })

  it('writes a restart row when uptime drops, not on the first tick', async () => {
    const { id, stub } = await makeServer()
    let uptimeMs = 100_000
    stub.handlers.set('serverinfo', () => {
      return { ...INFO, uptimeMs }
    })
    stub.becomeReady()
    await vi.waitFor(() => {
      expect(
        stub.sent.filter((c) => {
          return c.cmd === 'serverinfo'
        }).length
      ).toBe(2)
    })
    expect(await audits(id)).toHaveLength(0)

    uptimeMs = 5_000
    await vi.waitFor(async () => {
      expect(await audits(id)).toHaveLength(1)
    })
    await sleep(150)
    const rows = await audits(id)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ kind: 'restart', eventId: null })
  })

  it('stores day, weather and version only when one changes', async () => {
    const { id, stub } = await makeServer()
    let info = { ...INFO }
    stub.handlers.set('serverinfo', () => {
      return info
    })
    const states = () => {
      return app.db
        .select()
        .from(serverState)
        .where(eq(serverState.serverId, id))
        .orderBy(serverState.recordedAt)
    }
    stub.becomeReady()
    await vi.waitFor(async () => {
      expect(await states()).toHaveLength(1)
    })
    await sleep(150)
    expect(await states()).toHaveLength(1)

    info = { ...INFO, day: 4, weather: '' }
    await vi.waitFor(async () => {
      expect(await states()).toHaveLength(2)
    })
    await sleep(150)
    expect(await states()).toMatchObject([
      { day: 3, weather: 'clear', version: '1.0.0' },
      { day: 4, weather: null, version: '1.0.0' },
    ])
  })

  it('writes server.save to the save series', async () => {
    const { id, stub } = await makeServer()
    stub.gameEvent({ name: 'server.save', durationMs: 1234 }, 'save-1')
    await vi.waitFor(async () => {
      const [, value] = (await redis.client.call(
        'TS.GET',
        `ts:${id}:save`
      )) as [number, string]
      expect(value).toBe('1234')
    })
  })

  it('warns once per unknown event name', async () => {
    const warn = vi.spyOn(app.log, 'warn')
    const { stub } = await makeServer()
    stub.gameEvent({ name: 'player.dance' }, 'u1')
    stub.gameEvent({ name: 'player.dance' }, 'u2')
    await settle(app, stub)
    const unknown = warn.mock.calls.filter(([, message]) => {
      return message === 'unknown rcon event'
    })
    expect(unknown).toHaveLength(1)
    warn.mockRestore()
  })

  it('does not hand server.frames to ingest', async () => {
    const { id, stub } = await makeServer()
    const warn = vi.spyOn(app.log, 'warn')
    stub.gameEvent(
      {
        name: 'server.frames',
        start: 1_700_000_000_000,
        frame: 1,
        cpu: 1,
        frames: [8333],
      },
      'f1'
    )
    await settle(app, stub)
    expect(
      warn.mock.calls.some(([, message]) => {
        return message === 'unknown rcon event'
      })
    ).toBe(false)
    expect(await redis.client.exists(`ts:${id}:frames`)).toBe(1)
    warn.mockRestore()
  })

  it('forwards status changes and info ticks to live', async () => {
    const statuses: string[] = []
    const infos: number[] = []
    const { id, stub } = await makeServer()
    app.live.on('status', (e) => {
      if (e.serverId === id) statuses.push(e.status.state)
    })
    app.live.on('info', (e) => {
      if (e.serverId === id) infos.push(e.info.players)
    })
    stub.becomeReady()
    await vi.waitFor(() => {
      expect(statuses).toContain('online')
      expect(infos.length).toBeGreaterThan(0)
    })
  })
})
