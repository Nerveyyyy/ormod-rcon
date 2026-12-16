import { hasRole } from '@ormod/auth'
import { and, communityAdmin, eq, inArray, player } from '@ormod/database'
import type { FastifyRequest } from 'fastify'
import { orgServerIds } from '#lib/assert-server.js'
import { PermissionDenied } from '#lib/errors.js'
import type { Handler } from '#lib/server.js'
import {
  listLiveAdmins,
  removeAdminEverywhere,
  setAdminEverywhere,
} from '#rcon/admins.js'
import type {
  listCommunityAdminsSchema,
  removeCommunityAdminSchema,
  setCommunityAdminSchema,
} from './schemas.js'

export const listCommunityAdmins: Handler<
  typeof listCommunityAdminsSchema
> = async (request) => {
  const { db, rcon, log } = request.server
  const { organizationId } = request.member
  const [saved, live, all] = await Promise.all([
    db
      .select()
      .from(communityAdmin)
      .where(eq(communityAdmin.organizationId, organizationId)),
    listLiveAdmins(rcon, log, organizationId),
    orgServerIds(db, organizationId),
  ])

  const people = new Map<
    string,
    {
      permission: (typeof saved)[number]['permission'] | null
      servers: {
        serverId: string
        permission: (typeof saved)[number]['permission']
      }[]
    }
  >()
  for (const row of saved) {
    people.set(row.steamId, { permission: row.permission, servers: [] })
  }
  for (const { serverId, admins } of live) {
    for (const entry of admins) {
      const person = people.get(entry.steamId) ?? {
        permission: null,
        servers: [],
      }
      person.servers.push({ serverId, permission: entry.permission })
      people.set(entry.steamId, person)
    }
  }

  const names = new Map<string, string>()
  if (people.size > 0) {
    const rows = await db
      .select({ steamId: player.steamId, name: player.name })
      .from(player)
      .where(
        and(
          eq(player.organizationId, organizationId),
          inArray(player.steamId, [...people.keys()])
        )
      )
    for (const row of rows) names.set(row.steamId, row.name)
  }

  const items = [...people].map(([steamId, person]) => {
    return { steamId, name: names.get(steamId) ?? null, ...person }
  })
  items.sort((a, b) => {
    if ((a.permission === null) !== (b.permission === null)) {
      return a.permission === null ? 1 : -1
    }
    return (a.name ?? a.steamId).localeCompare(b.name ?? b.steamId)
  })

  const reached = new Set(
    live.map((entry) => {
      return entry.serverId
    })
  )
  return {
    items,
    unreachedServerIds: all.filter((id) => {
      return !reached.has(id)
    }),
  }
}

// Only an owner may touch a server level. The connect sync has no caller to
// check, so the rule has to hold when the row is written.
const assertMayChange = async (
  request: FastifyRequest,
  steamId: string,
  permission?: string
): Promise<void> => {
  if (hasRole(request.member.role, 'owner')) return
  if (permission === 'server') throw new PermissionDenied()
  const { db, rcon, log } = request.server
  const { organizationId } = request.member
  const [saved] = await db
    .select({ permission: communityAdmin.permission })
    .from(communityAdmin)
    .where(
      and(
        eq(communityAdmin.organizationId, organizationId),
        eq(communityAdmin.steamId, steamId)
      )
    )
  if (saved?.permission === 'server') throw new PermissionDenied()
  const live = await listLiveAdmins(rcon, log, organizationId)
  const onServerLevel = live.some(({ admins }) => {
    return admins.some((entry) => {
      return entry.steamId === steamId && entry.permission === 'server'
    })
  })
  if (onServerLevel) throw new PermissionDenied()
}

export const setCommunityAdmin: Handler<
  typeof setCommunityAdminSchema
> = async (request) => {
  const { steamId } = request.params
  const { permission } = request.body
  await assertMayChange(request, steamId, permission)
  const { db, rcon, log } = request.server
  const failedServerIds = await setAdminEverywhere(
    db,
    rcon,
    log,
    request.member.organizationId,
    steamId,
    permission
  )
  return { failedServerIds }
}

export const removeCommunityAdmin: Handler<
  typeof removeCommunityAdminSchema
> = async (request) => {
  const { steamId } = request.params
  await assertMayChange(request, steamId)
  const { db, rcon, log } = request.server
  const failedServerIds = await removeAdminEverywhere(
    db,
    rcon,
    log,
    request.member.organizationId,
    steamId
  )
  return { failedServerIds }
}
