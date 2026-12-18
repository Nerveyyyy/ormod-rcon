import { randomUUIDv7 } from 'node:crypto'
import {
  and,
  anticheatAlert,
  auditLog,
  ban,
  banServer,
  base,
  baseAuth,
  baseClear,
  chatMessage,
  connectionGap,
  createDatabase,
  eq,
  gameAudit,
  ilike,
  playerDeath,
  playerSession,
  playerSnapshot,
  server,
  serverTimeline,
} from '@ormod/database'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDatabase } from '../helpers/integration.js'

type Handle = Awaited<ReturnType<typeof createDatabase>>

const ORG = 'seed'

describe('rcon schema', () => {
  let handle: Handle

  beforeAll(async () => {
    handle = await createDatabase({
      connectionString: await createTestDatabase(),
    })
  }, 180_000)

  afterAll(async () => {
    await handle.pg.end()
  })

  const addServer = async (): Promise<string> => {
    const id = randomUUIDv7()
    await handle.db.insert(server).values({
      id,
      organizationId: ORG,
      name: id,
      host: `${id}.example.com`,
      port: 27_015,
      password: 'x',
    })
    return id
  }

  const chat = (serverId: string, eventId: string, message = 'hello') => {
    return {
      serverId,
      occurredAt: new Date(),
      eventId,
      steamId: '1',
      name: 'a',
      channel: 'global',
      message,
    }
  }

  it('dedupes an event id per server only', async () => {
    const a = await addServer()
    const b = await addServer()
    const insert = (serverId: string) => {
      return handle.db
        .insert(chatMessage)
        .values(chat(serverId, 'evt-1'))
        .onConflictDoNothing()
    }
    await insert(a)
    await insert(a)
    await insert(b)

    const rowsA = await handle.db
      .select()
      .from(chatMessage)
      .where(eq(chatMessage.serverId, a))
    const rowsB = await handle.db
      .select()
      .from(chatMessage)
      .where(eq(chatMessage.serverId, b))
    expect(rowsA).toHaveLength(1)
    expect(rowsB).toHaveLength(1)
  })

  it('allows one open session per player and server', async () => {
    const serverId = await addServer()
    const open = () => {
      return handle.db.insert(playerSession).values({
        serverId,
        steamId: '76561198000000001',
        joinedAt: new Date(),
        name: 'a',
      })
    }
    await open()
    await expect(open()).rejects.toThrow()

    await handle.db
      .update(playerSession)
      .set({ leftAt: new Date() })
      .where(eq(playerSession.serverId, serverId))
    await expect(open()).resolves.toBeDefined()
  })

  it('cascades server deletes and keeps audit rows', async () => {
    const serverId = await addServer()
    const steamId = '76561198000000002'
    const now = new Date()
    const banId = randomUUIDv7()
    const auditId = randomUUIDv7()
    await handle.db.insert(connectionGap).values({
      serverId,
      startedAt: now,
      cause: 'socket_drop',
    })
    await handle.db
      .insert(playerSession)
      .values({ serverId, steamId, joinedAt: now, name: 'a' })
    await handle.db.insert(chatMessage).values(chat(serverId, 'c1'))
    await handle.db.insert(playerDeath).values({
      serverId,
      occurredAt: now,
      eventId: 'd1',
      steamId,
      cause: 'fall',
      x: 0,
      y: 0,
      z: 0,
    })
    await handle.db.insert(anticheatAlert).values({
      serverId,
      occurredAt: now,
      eventId: 'a1',
      steamId,
      violation: 'speed',
      x: 0,
      y: 0,
      z: 0,
    })
    await handle.db.insert(auditLog).values({
      id: auditId,
      organizationId: ORG,
      actorType: 'system',
      actorLabel: 'system',
      serverId,
      action: 'server.delete',
    })
    await handle.db.insert(gameAudit).values({
      serverId,
      occurredAt: now,
      eventId: 'g1',
      steamId,
      kind: 'kick',
      auditLogId: auditId,
    })
    await handle.db.insert(playerSnapshot).values({
      serverId,
      steamId,
      kind: 'playerdata',
      data: {},
    })
    await handle.db.insert(ban).values({
      id: banId,
      organizationId: ORG,
      type: 'player',
      steamId,
      reason: 'test',
      scope: 'servers',
      source: 'panel',
    })
    await handle.db
      .insert(banServer)
      .values({ banId, serverId, steamId, reason: 'test', source: 'panel' })

    await handle.db.delete(server).where(eq(server.id, serverId))

    for (const table of [
      connectionGap,
      playerSession,
      chatMessage,
      playerDeath,
      anticheatAlert,
      gameAudit,
      playerSnapshot,
      banServer,
    ]) {
      const rows = await handle.db
        .select()
        .from(table)
        .where(eq(table.serverId, serverId))
      expect(rows).toHaveLength(0)
    }
    const [log] = await handle.db
      .select({ serverId: auditLog.serverId })
      .from(auditLog)
      .where(eq(auditLog.id, auditId))
    expect(log).toEqual({ serverId })
  })

  it('lists several kinds in the timeline in time order', async () => {
    const serverId = await addServer()
    const at = (seconds: number) => {
      return new Date(Date.UTC(2026, 11, 1, 0, 0, seconds))
    }
    await handle.db.insert(playerSession).values({
      serverId,
      steamId: '1',
      joinedAt: at(1),
      name: 'a',
    })
    await handle.db.insert(chatMessage).values({
      ...chat(serverId, 'c1'),
      occurredAt: at(2),
    })
    await handle.db.insert(gameAudit).values({
      serverId,
      occurredAt: at(3),
      kind: 'restart',
    })
    await handle.db.insert(anticheatAlert).values({
      serverId,
      occurredAt: at(0),
      eventId: 'a1',
      steamId: '1',
      violation: 'speed',
      x: 0,
      y: 0,
      z: 0,
    })

    const rows = await handle.db
      .select()
      .from(serverTimeline)
      .where(eq(serverTimeline.serverId, serverId))
      .orderBy(serverTimeline.occurredAt)
    expect(
      rows.map((row) => {
        return row.kind
      })
    ).toEqual(['anticheat', 'join', 'chat', 'audit'])
  })

  it('lists base events and skips inferred auth rows', async () => {
    const serverId = await addServer()
    const at = (seconds: number) => {
      return new Date(Date.UTC(2026, 11, 2, 0, 0, seconds))
    }
    const [first, second] = await handle.db
      .insert(base)
      .values(
        [1, 2].map((gameBaseId) => {
          return {
            serverId,
            gameBaseId,
            x: 0,
            y: 0,
            z: 0,
            poi: false,
            firstSeenAt: at(0),
            lastSeenAt: at(0),
          }
        })
      )
      .returning({ id: base.id })
    await handle.db.insert(baseAuth).values([
      { baseId: first?.id ?? '', steamId: '1', authorizedAt: at(1) },
      {
        baseId: first?.id ?? '',
        steamId: '2',
        authorizedAt: at(2),
        inferred: true,
      },
    ])
    await handle.db.insert(baseClear).values([
      { baseId: first?.id ?? '', clearedAt: at(3), reason: 'destroyed' },
      { baseId: second?.id ?? '', clearedAt: at(4), reason: 'cleared' },
    ])

    const rows = await handle.db
      .select()
      .from(serverTimeline)
      .where(eq(serverTimeline.serverId, serverId))
      .orderBy(serverTimeline.occurredAt)
    expect(
      rows.map((row) => {
        return [row.kind, row.steamId]
      })
    ).toEqual([
      ['base_auth', '1'],
      ['base_raid', null],
      ['base_clear', null],
    ])
  })

  it('searches chat messages by substring', async () => {
    const serverId = await addServer()
    await handle.db
      .insert(chatMessage)
      .values([
        chat(serverId, 's1', 'selling a FOObar'),
        chat(serverId, 's2', 'nothing here'),
      ])

    const rows = await handle.db
      .select({ message: chatMessage.message })
      .from(chatMessage)
      .where(
        and(
          eq(chatMessage.serverId, serverId),
          ilike(chatMessage.message, '%foo%')
        )
      )
    expect(rows).toEqual([{ message: 'selling a FOObar' }])
  })
})
