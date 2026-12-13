import type { z } from 'zod'
import type { Handler } from '../../../../app.js'
import type { ServerParams } from '../../schemas.js'
import type { AdminBody, AdminEntryParams, AdminsResponse } from './schemas.js'

export const getAdmins: Handler<{
  params: typeof ServerParams
  response: { 200: typeof AdminsResponse }
}> = async (request) => {
  return request.rcon.admins.list()
}

export const setAdmin: Handler<{
  params: typeof ServerParams
  body: typeof AdminBody
  response: { 204: z.ZodUndefined }
}> = async (request, reply) => {
  const { steamId, permission } = request.body
  await request.rcon.admins.set(steamId, permission)
  return reply.code(204).send()
}

export const removeAdmin: Handler<{
  params: typeof AdminEntryParams
  response: { 204: z.ZodUndefined }
}> = async (request, reply) => {
  await request.rcon.admins.remove(request.params.steamId)
  return reply.code(204).send()
}
