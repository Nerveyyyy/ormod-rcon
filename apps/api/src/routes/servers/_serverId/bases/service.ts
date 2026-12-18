import { and, asc, base, baseAuth, eq, isNull, player } from '@ormod/database'
import { assertServer } from '#lib/assert-server.js'
import type { Handler } from '#lib/server.js'
import { toWire } from '#lib/wire.js'
import type { listServerBasesSchema } from './schemas.js'

interface Authorized {
  steamId: string
  name: string | null
  owner: boolean
  authorizedAt: string
}

export const listServerBases: Handler<typeof listServerBasesSchema> = async (
  request
) => {
  const { db } = request.server
  const { organizationId } = request.member
  const { serverId } = request.params
  await assertServer(db, organizationId, serverId)
  const rows = await db
    .select({
      base,
      steamId: baseAuth.steamId,
      name: player.name,
      owner: baseAuth.owner,
      authorizedAt: baseAuth.authorizedAt,
    })
    .from(baseAuth)
    .innerJoin(base, eq(base.id, baseAuth.baseId))
    .leftJoin(
      player,
      and(
        eq(player.organizationId, organizationId),
        eq(player.steamId, baseAuth.steamId)
      )
    )
    .where(and(eq(base.serverId, serverId), isNull(baseAuth.removedAt)))
    .orderBy(asc(baseAuth.authorizedAt))
  const bases = new Map<
    string,
    {
      id: string
      gameBaseId: number
      x: number
      y: number
      z: number
      poi: boolean
      active: boolean | null
      teamAllowed: boolean | null
      authorized: Authorized[]
    }
  >()
  for (const { base: row, ...auth } of rows) {
    const found = bases.get(row.id) ?? {
      id: row.id,
      gameBaseId: row.gameBaseId,
      x: row.x,
      y: row.y,
      z: row.z,
      poi: row.poi,
      active: row.active,
      teamAllowed: row.teamAllowed,
      authorized: [],
    }
    found.authorized.push(toWire(auth))
    bases.set(row.id, found)
  }
  return { items: [...bases.values()] }
}
