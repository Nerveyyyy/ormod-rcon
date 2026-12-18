import { randomUUIDv7 } from 'node:crypto'
import type { DatabaseHandle } from '@ormod/database'
import {
  createDatabase,
  organization,
  playerHit,
  playerSession,
  playerSnapshot,
  server,
} from '@ormod/database'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { backfillHits } from '#rcon/combat-log.js'
import { createTestDatabase } from '../helpers/integration.js'

const LONG = '76561198000000001'
const SHORT = '76561198000000002'
const LONG_NAME = 'a_very_long_player_alias'
const NOW = new Date('2026-12-01T12:00:00.000Z')

// CheckLength from the game
const pad = (name: string): string => {
  if (name.length > 16) return `${name.slice(0, 16)}..\t`
  return name.length < 8 ? `${name}\t\t` : `${name}\t`
}

const line = (
  age: number,
  shooter: string,
  bullet: string,
  target: string,
  location: string,
  tail: string
): string => {
  return `${age}s\t${pad(shooter)}${pad(bullet)}${pad(target)}${pad(location)}${tail}`
}

const HIT_A = '12.5\t\t0.5\t\t100\t\t60'
const HIT_B = '3\t\t0\t\t80\t\t70'

describe('backfillHits', () => {
  let handle: DatabaseHandle
  let serverId = ''

  const snapshot = (steamId: string, ageOffset: number, lines: string[]) => {
    return {
      serverId,
      steamId,
      kind: 'combatlog' as const,
      data: { steamId, lines },
      createdAt: new Date(NOW.getTime() + ageOffset * 1000),
    }
  }

  beforeAll(async () => {
    handle = await createDatabase({
      connectionString: await createTestDatabase(),
      max: 2,
    })
    const { db } = handle
    const [org] = await db
      .insert(organization)
      .values({
        id: randomUUIDv7(),
        name: 'Ormod',
        slug: randomUUIDv7(),
        createdAt: NOW,
      })
      .returning({ id: organization.id })
    serverId = randomUUIDv7()
    await db.insert(server).values({
      id: serverId,
      organizationId: org!.id,
      name: 'Backfill',
      host: 'backfill.example.com',
      port: 27_015,
      password: 'secret',
      enabled: false,
    })
    await db.insert(playerSession).values(
      [
        [LONG, LONG_NAME],
        [SHORT, 'Rook'],
      ].map(([steamId, name]) => {
        return { serverId, steamId: steamId!, name: name!, joinedAt: NOW }
      })
    )
    // the long player's log was read at +0s, the short player's at +10s, so the
    // same hit has ages 20 and 30 in them and happened at NOW - 20s
    await db.insert(playerSnapshot).values([
      snapshot(LONG, 0, [
        line(20, LONG_NAME, 'rifle', 'Rook', 'Head', HIT_A),
        line(5, 'Rook', 'fists', LONG_NAME, 'Thorax', HIT_B),
        line(2, LONG_NAME, 'rifle', 'Rook', 'Head', '1\t\tprojectile invalid'),
        // a second shot with the same result, not a copy of the first
        line(2, LONG_NAME, 'rifle', 'Rook', 'Head', '1\t\tprojectile invalid'),
        'awaiting event in last 10 seconds',
        'garbage',
      ]),
      snapshot(SHORT, 10, [
        line(30, LONG_NAME, 'rifle', 'Rook', 'Head', HIT_A),
        line(15, 'Rook', 'fists', LONG_NAME, 'Thorax', HIT_B),
      ]),
    ])
  })

  afterAll(async () => {
    await handle?.pg.end()
  })

  it('stores each hit once with both steam ids, and nothing changes on a re-run', async () => {
    const first = await backfillHits(handle.db)
    expect(first).toEqual({
      snapshots: 2,
      lines: 8,
      unknown: 1,
      inserted: 4,
      updated: 0,
      alreadyPresent: 0,
      insertedWithoutSteamIds: 0,
    })

    const rows = await handle.db.select().from(playerHit)
    expect(rows).toHaveLength(4)
    const dealt = rows.find((row) => {
      return row.oldHp === 100
    })
    expect(dealt).toMatchObject({
      serverId,
      shooterSteamId: LONG,
      shooter: 'a_very_long_play',
      targetSteamId: SHORT,
      target: 'Rook',
      hitLocation: 'Head',
      bulletType: 'rifle',
      inferred: true,
      eventId: null,
      weapon: null,
      newHp: 60,
    })
    expect(
      Math.abs(dealt!.occurredAt.getTime() - (NOW.getTime() - 20_000))
    ).toBeLessThanOrEqual(1000)
    const taken = rows.find((row) => {
      return row.oldHp === 80
    })
    expect(taken).toMatchObject({ shooterSteamId: SHORT, targetSteamId: LONG })
    const invalid = rows.filter((row) => {
      return row.oldHp === -1
    })
    expect(invalid).toHaveLength(2)
    expect(invalid[0]).toMatchObject({
      shooterSteamId: LONG,
      targetSteamId: null,
      penetration: -1,
      newHp: -1,
    })

    const second = await backfillHits(handle.db)
    expect(second).toMatchObject({
      inserted: 0,
      updated: 0,
      alreadyPresent: 4,
    })
    expect(await handle.db.select().from(playerHit)).toEqual(rows)
  })
})
