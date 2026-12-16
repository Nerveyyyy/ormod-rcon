import { hasRole } from '@ormod/auth'
import { PermissionDenied } from '#lib/errors.js'
import type { Handler } from '#lib/server.js'
import { recordServerAdmin } from '#rcon/admins.js'
import type {
  listAdminsSchema,
  removeAdminSchema,
  setAdminSchema,
} from './schemas.js'

export const listAdmins: Handler<typeof listAdminsSchema> = async (request) => {
  return request.rcon.admins.list()
}

export const setAdmin: Handler<typeof setAdminSchema> = async (
  request,
  reply
) => {
  const { steamId, permission } = request.body
  if (permission === 'server' && !hasRole(request.member.role, 'owner')) {
    throw new PermissionDenied()
  }
  await request.rcon.admins.set(steamId, permission)
  await recordServerAdmin(
    request.server.db,
    request.member.organizationId,
    request.params.serverId,
    steamId,
    permission
  )
  return reply.code(204).send()
}

export const removeAdmin: Handler<typeof removeAdminSchema> = async (
  request,
  reply
) => {
  const { steamId } = request.params
  const { admins } = await request.rcon.admins.list()
  const current = admins.find((entry) => {
    return entry.steamId === steamId
  })
  if (
    current?.permission === 'server' &&
    !hasRole(request.member.role, 'owner')
  ) {
    throw new PermissionDenied()
  }
  await request.rcon.admins.remove(steamId)
  await recordServerAdmin(
    request.server.db,
    request.member.organizationId,
    request.params.serverId,
    steamId,
    null
  )
  return reply.code(204).send()
}
