import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lte,
  or,
  player,
  playerDeath,
  playerPosition,
  serverWorld,
  sql,
} from '@ormod/database'
import { assertServer } from '#lib/assert-server.js'
import type { Handler } from '#lib/server.js'
import { diedOnSeed } from '#lib/worlds.js'
import type { getServerMovementSchema, MovementResponse } from './schemas.js'

const MAX_FRAMES = 2_160

export const getServerMovement: Handler<
  typeof getServerMovementSchema
> = async (request) => {
  const { db } = request.server
  const { organizationId } = request.member
  const { serverId } = request.params
  const { from, to } = request.query
  await assertServer(db, organizationId, serverId)

  const [world] = await db
    .select({ seed: serverWorld.seed })
    .from(serverWorld)
    .where(eq(serverWorld.serverId, serverId))
    .orderBy(desc(serverWorld.wipedAt))
    .limit(1)
  const seed = world?.seed ?? null
  const fromDate = new Date(from)
  const toDate = new Date(to)

  const inSpan = and(
    eq(playerPosition.serverId, serverId),
    gt(playerPosition.recordedAt, fromDate),
    lte(playerPosition.recordedAt, toDate),
    or(
      isNull(playerPosition.worldId),
      seed === null ? undefined : eq(serverWorld.seed, seed)
    )
  )
  const [counted] = await db
    .select({ total: count() })
    .from(playerPosition)
    .leftJoin(serverWorld, eq(serverWorld.id, playerPosition.worldId))
    .where(inSpan)

  const columns = {
    at: playerPosition.recordedAt,
    steamIds: playerPosition.steamIds,
    x: playerPosition.x,
    z: playerPosition.z,
  }
  // past MAX_FRAMES, the first row of each of MAX_FRAMES equal parts of the span
  const part = sql`least(${sql.raw(String(MAX_FRAMES - 1))}, floor((extract(epoch from ${playerPosition.recordedAt}) * 1000 - ${sql.raw(String(from))}::float8) * ${sql.raw(String(MAX_FRAMES))} / ${sql.raw(String(to - from))}::float8))`
  const kept =
    counted!.total <= MAX_FRAMES
      ? await db
          .select(columns)
          .from(playerPosition)
          .leftJoin(serverWorld, eq(serverWorld.id, playerPosition.worldId))
          .where(inSpan)
          .orderBy(asc(playerPosition.recordedAt))
      : await db
          .selectDistinctOn([part], columns)
          .from(playerPosition)
          .leftJoin(serverWorld, eq(serverWorld.id, playerPosition.worldId))
          .where(inSpan)
          .orderBy(part, asc(playerPosition.recordedAt))

  const deathRows = await db
    .select()
    .from(playerDeath)
    .where(
      and(
        eq(playerDeath.serverId, serverId),
        gt(playerDeath.occurredAt, fromDate),
        lte(playerDeath.occurredAt, toDate),
        diedOnSeed(db, seed)
      )
    )
    .orderBy(asc(playerDeath.occurredAt))

  const ids = new Map<string, number>()
  const indexOf = (steamId: string): number => {
    let index = ids.get(steamId)
    if (index === undefined) {
      index = ids.size
      ids.set(steamId, index)
    }
    return index
  }

  const frames = kept.map((row) => {
    return {
      at: row.at.getTime(),
      players: row.steamIds.map((steamId) => {
        return indexOf(String(steamId))
      }),
      x: row.x,
      z: row.z,
    }
  })
  const deaths = deathRows.map((death) => {
    return {
      id: death.id,
      at: death.occurredAt.getTime(),
      player: indexOf(death.steamId),
      killer: death.killerSteamId ? indexOf(death.killerSteamId) : null,
      killerName: death.killerSteamId ? death.killerName : death.killer,
      weapon: death.weapon,
      cause: death.cause,
      distance: death.distance,
      headshot: death.headshot,
      x: death.x,
      z: death.z,
    }
  })

  const names = ids.size
    ? await db
        .select({ steamId: player.steamId, name: player.name })
        .from(player)
        .where(
          and(
            eq(player.organizationId, organizationId),
            inArray(player.steamId, [...ids.keys()])
          )
        )
    : []
  const nameOf = new Map(
    names.map(({ steamId, name }) => {
      return [steamId, name]
    })
  )
  const players = [...ids.keys()].map((steamId) => {
    return { steamId, name: nameOf.get(steamId) ?? steamId }
  })

  const response: MovementResponse = { seed, players, frames, deaths }
  return response
}
