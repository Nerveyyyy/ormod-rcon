import type { DbClient } from '@ormod/database'
import {
  and,
  communityAdmin,
  eq,
  inArray,
  isNull,
  notInArray,
  server,
  serverAdminOverride,
} from '@ormod/database'
import type { FastifyBaseLogger } from 'fastify'
import type { PermissionLevel, Rcon } from 'ormod-rcon'
import { orgServerIds, orgServers } from '#lib/assert-server.js'
import type { RconContext, RconManager } from './manager.js'

type Wanted = PermissionLevel | null
type Listed = Map<string, PermissionLevel>

export interface LiveAdmins {
  serverId: string
  admins: { steamId: string; permission: PermissionLevel }[]
}

const readListed = async (rcon: Rcon): Promise<Listed> => {
  const { admins } = await rcon.admins.list()
  return new Map(
    admins.map((entry) => {
      return [entry.steamId, entry.permission]
    })
  )
}

const sendIfDifferent = async (
  rcon: Rcon,
  listed: Listed,
  steamId: string,
  wanted: Wanted
): Promise<void> => {
  if ((listed.get(steamId) ?? null) === wanted) return
  if (wanted) {
    await rcon.admins.set(steamId, wanted)
  } else {
    await rcon.admins.remove(steamId)
  }
}

// Sends only what differs. A person with no community row and no override on
// this server is not managed, so the game's entry stays.
export const syncAdmins = async (
  db: DbClient,
  ctx: RconContext
): Promise<void> => {
  const { organizationId, serverId, rcon } = ctx
  const [saved, overrides] = await Promise.all([
    db
      .select()
      .from(communityAdmin)
      .where(eq(communityAdmin.organizationId, organizationId)),
    db
      .select()
      .from(serverAdminOverride)
      .where(eq(serverAdminOverride.serverId, serverId)),
  ])
  if (saved.length === 0 && overrides.length === 0) return

  const wanted = new Map<string, Wanted>()
  for (const row of saved) wanted.set(row.steamId, row.permission)
  for (const row of overrides) wanted.set(row.steamId, row.permission)

  const listed = await readListed(rcon)
  for (const [steamId, permission] of wanted) {
    await sendIfDifferent(rcon, listed, steamId, permission)
  }

  // a null override with no community row only held a pending removal
  await db.delete(serverAdminOverride).where(
    and(
      eq(serverAdminOverride.serverId, serverId),
      isNull(serverAdminOverride.permission),
      saved.length > 0
        ? notInArray(
            serverAdminOverride.steamId,
            saved.map((row) => {
              return row.steamId
            })
          )
        : undefined
    )
  )
}

// Asks every connected server of the community, a server that fails to
// answer counts as not reached.
export const listLiveAdmins = async (
  rcon: RconManager,
  log: FastifyBaseLogger,
  organizationId: string
): Promise<LiveAdmins[]> => {
  const answers = await Promise.all(
    rcon.online(organizationId).map(async (entry) => {
      try {
        const { admins } = await entry.rcon.admins.list()
        return { serverId: entry.serverId, admins }
      } catch (err) {
        log.warn({ err, serverId: entry.serverId }, 'could not list admins')
        return null
      }
    })
  )
  return answers.filter((answer) => {
    return answer !== null
  })
}

// Runs the change on every connected server in parallel. A failure is
// logged and reported, the server gets the list on its next connect.
const applyOnline = async (
  rcon: RconManager,
  db: DbClient,
  log: FastifyBaseLogger,
  organizationId: string,
  steamId: string,
  wanted: Wanted
): Promise<string[]> => {
  const done = new Set<string>()
  await Promise.all(
    rcon.online(organizationId).map(async (entry) => {
      try {
        const listed = await readListed(entry.rcon)
        await sendIfDifferent(entry.rcon, listed, steamId, wanted)
        if (wanted === null) {
          await db
            .delete(serverAdminOverride)
            .where(
              and(
                eq(serverAdminOverride.serverId, entry.serverId),
                eq(serverAdminOverride.steamId, steamId),
                isNull(serverAdminOverride.permission)
              )
            )
        }
        done.add(entry.serverId)
      } catch (err) {
        log.warn(
          { err, serverId: entry.serverId },
          'could not change the admin level'
        )
      }
    })
  )
  const all = await orgServerIds(db, organizationId)
  return all.filter((id) => {
    return !done.has(id)
  })
}

export const setAdminEverywhere = async (
  db: DbClient,
  rcon: RconManager,
  log: FastifyBaseLogger,
  organizationId: string,
  steamId: string,
  permission: PermissionLevel
): Promise<string[]> => {
  await db.transaction(async (tx) => {
    await tx
      .insert(communityAdmin)
      .values({ organizationId, steamId, permission })
      .onConflictDoUpdate({
        target: [communityAdmin.organizationId, communityAdmin.steamId],
        set: { permission },
      })
    await tx
      .delete(serverAdminOverride)
      .where(
        and(
          eq(serverAdminOverride.steamId, steamId),
          inArray(serverAdminOverride.serverId, orgServers(db, organizationId))
        )
      )
  })
  return applyOnline(rcon, db, log, organizationId, steamId, permission)
}

// Servers that stay offline keep a null override, so the next connect
// removes the person there.
export const removeAdminEverywhere = async (
  db: DbClient,
  rcon: RconManager,
  log: FastifyBaseLogger,
  organizationId: string,
  steamId: string
): Promise<string[]> => {
  await db.transaction(async (tx) => {
    await tx
      .delete(communityAdmin)
      .where(
        and(
          eq(communityAdmin.organizationId, organizationId),
          eq(communityAdmin.steamId, steamId)
        )
      )
    const servers = await tx
      .select({ id: server.id })
      .from(server)
      .where(eq(server.organizationId, organizationId))
    if (servers.length === 0) return
    await tx
      .insert(serverAdminOverride)
      .values(
        servers.map((row) => {
          return { serverId: row.id, steamId, permission: null }
        })
      )
      .onConflictDoUpdate({
        target: [serverAdminOverride.serverId, serverAdminOverride.steamId],
        set: { permission: null },
      })
  })
  return applyOnline(rcon, db, log, organizationId, steamId, null)
}

// After the game took a one-server change. A person on the community list
// keeps the exception through reconnects, anyone else has nothing to keep.
export const recordServerAdmin = async (
  db: DbClient,
  organizationId: string,
  serverId: string,
  steamId: string,
  permission: Wanted
): Promise<void> => {
  const [saved] = await db
    .select({ steamId: communityAdmin.steamId })
    .from(communityAdmin)
    .where(
      and(
        eq(communityAdmin.organizationId, organizationId),
        eq(communityAdmin.steamId, steamId)
      )
    )
  if (!saved) {
    await db
      .delete(serverAdminOverride)
      .where(
        and(
          eq(serverAdminOverride.serverId, serverId),
          eq(serverAdminOverride.steamId, steamId)
        )
      )
    return
  }
  await db
    .insert(serverAdminOverride)
    .values({ serverId, steamId, permission })
    .onConflictDoUpdate({
      target: [serverAdminOverride.serverId, serverAdminOverride.steamId],
      set: { permission },
    })
}
