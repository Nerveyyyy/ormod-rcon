import type { ServerGrant } from '@ormod/auth'
import { canOnServer, serversWhere } from '@ormod/auth'
import type { DbClient } from '@ormod/database'
import { and, eq, inArray, isNull, playerMute } from '@ormod/database'
import type { FastifyRequest } from 'fastify'
import type { Rcon } from 'ormod-rcon'
import { assertServers, orgServerIds } from '#lib/assert-server.js'
import {
  GameCommandFailed,
  PermissionDenied,
  ServerNotFound,
} from '#lib/errors.js'
import type { Handler } from '#lib/server.js'
import { applyMute, liftMute } from '#rcon/mutes.js'
import type {
  listMutesSchema,
  mutePlayerSchema,
  unmutePlayerSchema,
} from './schemas.js'

const loadOpen = async (
  db: DbClient,
  organizationId: string,
  steamId: string,
  visible: string[] | null
) => {
  const rows = await db
    .select()
    .from(playerMute)
    .where(
      and(
        eq(playerMute.steamId, steamId),
        isNull(playerMute.unmutedAt),
        inArray(playerMute.serverId, await orgServerIds(db, organizationId)),
        visible ? inArray(playerMute.serverId, visible) : undefined
      )
    )
    .orderBy(playerMute.mutedAt)
  return {
    items: rows.map((row) => {
      return {
        serverId: row.serverId,
        mutedAt: row.mutedAt.toISOString(),
        reason: row.reason,
        source: row.source,
        mutedByUserId: row.mutedByUserId,
      }
    }),
  }
}

// An explicit list must all be operable. No list means every server the
// member can operate.
const targetsOf = async (
  db: DbClient,
  member: { organizationId: string; grants: ServerGrant[] },
  requested: string[] | undefined
): Promise<string[]> => {
  const { organizationId, grants } = member
  const ids = [...new Set(requested ?? [])]
  if (ids.length > 0) {
    await assertServers(db, organizationId, ids)
    for (const id of ids) {
      if (!canOnServer(grants, { server: ['operate'] }, id)) {
        throw new PermissionDenied()
      }
    }
    return ids
  }
  const all = await orgServerIds(db, organizationId)
  const operable = serversWhere(grants, { server: ['operate'] })
  const targets = operable
    ? all.filter((id) => {
        return operable.includes(id)
      })
    : all
  if (targets.length === 0) throw new ServerNotFound()
  return targets
}

// Offline servers keep the row and get the command on their next ready.
const runEach = async (
  request: FastifyRequest,
  targets: string[],
  run: (serverId: string, rcon: Rcon | null) => Promise<void>
): Promise<void> => {
  const { rcon, log } = request.server
  const { organizationId } = request.member
  const results = await Promise.all(
    targets.map(async (serverId) => {
      let client: Rcon | null = null
      try {
        client = rcon.client(serverId, organizationId)
      } catch {
        // offline or disabled
      }
      try {
        await run(serverId, client)
        return true
      } catch (err) {
        log.warn({ err, serverId }, 'mute command failed')
        return false
      }
    })
  )
  if (!results.includes(true)) throw new GameCommandFailed()
}

export const listMutes: Handler<typeof listMutesSchema> = async (request) => {
  const { organizationId, grants } = request.member
  return loadOpen(
    request.server.db,
    organizationId,
    request.params.steamId,
    serversWhere(grants, { server: ['read'] })
  )
}

export const mutePlayer: Handler<typeof mutePlayerSchema> = async (request) => {
  const { db } = request.server
  const { organizationId, userId, grants } = request.member
  const { steamId } = request.params
  const targets = await targetsOf(db, request.member, request.body.serverIds)
  const by = { userId, reason: request.body.reason ?? null }
  await runEach(request, targets, (serverId, client) => {
    return applyMute(db, serverId, steamId, client, by)
  })
  return loadOpen(
    db,
    organizationId,
    steamId,
    serversWhere(grants, { server: ['read'] })
  )
}

export const unmutePlayer: Handler<typeof unmutePlayerSchema> = async (
  request
) => {
  const { db } = request.server
  const { organizationId, userId, grants } = request.member
  const { steamId } = request.params
  const targets = await targetsOf(db, request.member, request.body.serverIds)
  await runEach(request, targets, (serverId, client) => {
    return liftMute(db, serverId, steamId, client, userId)
  })
  return loadOpen(
    db,
    organizationId,
    steamId,
    serversWhere(grants, { server: ['read'] })
  )
}
