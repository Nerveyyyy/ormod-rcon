import {
  and,
  asc,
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
} from '@ormod/database'
import { assertServer } from '#lib/assert-server.js'
import type { Handler } from '#lib/server.js'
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

  const worlds = await db
    .select({ seed: serverWorld.seed, wipedAt: serverWorld.wipedAt })
    .from(serverWorld)
    .where(eq(serverWorld.serverId, serverId))
    .orderBy(desc(serverWorld.wipedAt))
  const seed = worlds[0]?.seed ?? null
  const fromDate = new Date(from)
  const toDate = new Date(to)

  const rows = await db
    .select({
      at: playerPosition.recordedAt,
      steamIds: playerPosition.steamIds,
      x: playerPosition.x,
      z: playerPosition.z,
    })
    .from(playerPosition)
    .leftJoin(serverWorld, eq(serverWorld.id, playerPosition.worldId))
    .where(
      and(
        eq(playerPosition.serverId, serverId),
        gt(playerPosition.recordedAt, fromDate),
        lte(playerPosition.recordedAt, toDate),
        or(
          isNull(playerPosition.worldId),
          seed === null ? undefined : eq(serverWorld.seed, seed)
        )
      )
    )
    .orderBy(asc(playerPosition.recordedAt))

  // the first row of each of MAX_FRAMES equal parts of the span
  const kept: typeof rows = []
  if (rows.length <= MAX_FRAMES) {
    kept.push(...rows)
  } else {
    let last = -1
    for (const row of rows) {
      const part = Math.min(
        MAX_FRAMES - 1,
        Math.floor(((row.at.getTime() - from) * MAX_FRAMES) / (to - from))
      )
      if (part === last) continue
      last = part
      kept.push(row)
    }
  }

  const deathRows = await db
    .select()
    .from(playerDeath)
    .where(
      and(
        eq(playerDeath.serverId, serverId),
        gt(playerDeath.occurredAt, fromDate),
        lte(playerDeath.occurredAt, toDate)
      )
    )
    .orderBy(asc(playerDeath.occurredAt))
  // worlds are newest first, so the first one at or before the death is its world
  const onThisSeed = deathRows.filter((death) => {
    const world = worlds.find(({ wipedAt }) => {
      return wipedAt <= death.occurredAt
    })
    return !world || world.seed === seed
  })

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
  const deaths = onThisSeed.map((death) => {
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
