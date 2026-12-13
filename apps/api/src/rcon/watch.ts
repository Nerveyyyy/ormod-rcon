import type { DbClient } from '@ormod/database'
import {
  and,
  desc,
  eq,
  isNull,
  lt,
  or,
  organizationSettings,
  playerSession,
  playerSnapshot,
  server,
  sql,
  watchedPlayer,
} from '@ormod/database'
import type { Redis } from '@ormod/redis'
import type { FastifyBaseLogger } from 'fastify'
import type { Rcon } from 'ormod-rcon'
import { DAY_MS, FlagSettings } from '../lib/schemas.js'
import type { RconManager } from './manager.js'

const POLLED_RETENTION_MS = 30 * DAY_MS

const MINUTE_MS = 60_000
const DEFAULT_MINUTES = FlagSettings.parse({}).watchIntervalMinutes
// the poll marker outlives the longest interval, so a flushed key only costs one early poll
const MARKER_SECONDS = 2 * 86_400

type Kind = typeof playerSnapshot.$inferInsert.kind

const KINDS: { kind: Kind; fetch: (rcon: Rcon, steamId: string) => unknown }[] =
  [
    {
      kind: 'playerdata',
      fetch: (rcon, steamId) => {
        return rcon.players.get(steamId)
      },
    },
    {
      kind: 'inventory',
      fetch: (rcon, steamId) => {
        return rcon.players.inventory(steamId)
      },
    },
    {
      kind: 'party',
      fetch: (rcon, steamId) => {
        return rcon.players.party(steamId)
      },
    },
    {
      kind: 'combatlog',
      fetch: (rcon, steamId) => {
        return rcon.players.combatLog(steamId)
      },
    },
  ]

// A stable offset per player, up to a fifth of the interval, so players who
// joined together do not poll in the same tick forever.
export const jitterOf = (steamId: string, intervalMs: number): number => {
  return Number(steamId.slice(-9)) % Math.max(1, Math.floor(intervalMs / 5))
}

export const isDue = (
  now: number,
  last: number | null,
  intervalMs: number,
  steamId: string
): boolean => {
  return (
    last === null || now >= last + intervalMs + jitterOf(steamId, intervalMs)
  )
}

export interface WatchDeps {
  db: DbClient
  redis: Redis
  rcon: RconManager
  log: FastifyBaseLogger
}

// jsonb compares by value, so key order from the game does not matter
const store = async (
  db: DbClient,
  serverId: string,
  steamId: string,
  kind: Kind,
  data: unknown
): Promise<void> => {
  const [latest] = await db
    .select({
      same: sql<boolean>`${playerSnapshot.data} = ${JSON.stringify(data)}::jsonb`,
    })
    .from(playerSnapshot)
    .where(
      and(
        eq(playerSnapshot.serverId, serverId),
        eq(playerSnapshot.steamId, steamId),
        eq(playerSnapshot.kind, kind)
      )
    )
    .orderBy(desc(playerSnapshot.createdAt), desc(playerSnapshot.id))
    .limit(1)
  if (latest?.same) return
  await db
    .insert(playerSnapshot)
    .values({ serverId, steamId, kind, data, polled: true })
}

// Snapshots every watched player who is online now on a watched server and
// whose interval has passed. Runs from a tick, so the interval rounds up to it.
export const pollWatched = async (
  { db, redis, rcon, log }: WatchDeps,
  now = Date.now()
): Promise<void> => {
  const rows = await db
    .select({
      organizationId: watchedPlayer.organizationId,
      steamId: watchedPlayer.steamId,
      serverId: playerSession.serverId,
      minutes: organizationSettings.watchIntervalMinutes,
    })
    .from(watchedPlayer)
    .innerJoin(server, eq(server.organizationId, watchedPlayer.organizationId))
    .innerJoin(
      playerSession,
      and(
        eq(playerSession.serverId, server.id),
        eq(playerSession.steamId, watchedPlayer.steamId),
        isNull(playerSession.leftAt)
      )
    )
    .leftJoin(
      organizationSettings,
      eq(organizationSettings.organizationId, watchedPlayer.organizationId)
    )
    .where(
      or(
        eq(sql`cardinality(${watchedPlayer.serverIds})`, 0),
        sql`${server.id} = any(${watchedPlayer.serverIds})`
      )
    )

  await Promise.all(
    rows.map(async ({ organizationId, steamId, serverId, minutes }) => {
      let client: Rcon
      try {
        client = rcon.client(serverId, organizationId)
      } catch {
        // offline or disabled, the next tick looks again
        return
      }
      const key = `watch:${serverId}:${steamId}`
      try {
        const stored = await redis.get(key)
        const intervalMs = (minutes ?? DEFAULT_MINUTES) * MINUTE_MS
        if (
          !isDue(
            now,
            stored === null ? null : Number(stored),
            intervalMs,
            steamId
          )
        ) {
          return
        }
        // set first, so a player the game cannot answer is retried next interval
        await redis.set(key, String(now), 'EX', MARKER_SECONDS)
        for (const { kind, fetch } of KINDS) {
          await store(db, serverId, steamId, kind, await fetch(client, steamId))
        }
      } catch (err) {
        log.error({ err, serverId, steamId }, 'could not poll a watched player')
      }
    })
  )
}

export const purgePolled = async (
  db: DbClient,
  now = Date.now()
): Promise<void> => {
  await db
    .delete(playerSnapshot)
    .where(
      and(
        eq(playerSnapshot.polled, true),
        lt(playerSnapshot.createdAt, new Date(now - POLLED_RETENTION_MS))
      )
    )
}
