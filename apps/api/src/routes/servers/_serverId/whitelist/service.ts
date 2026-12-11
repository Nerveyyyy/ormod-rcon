import type { z } from 'zod'
import type { ServerParams } from '../../schemas.js'
import type { Handler } from '../../../../app.js'
import type {
  WhitelistBody,
  WhitelistEntryParams,
  WhitelistResponse,
} from './schemas.js'

export const getWhitelist: Handler<{
  params: typeof ServerParams
  response: { 200: typeof WhitelistResponse }
}> = async (request) => {
  return request.rcon.whitelist.list()
}

export const addToWhitelist: Handler<{
  params: typeof ServerParams
  body: typeof WhitelistBody
  response: { 204: z.ZodUndefined }
}> = async (request, reply) => {
  await request.rcon.whitelist.add(request.body.steamId)
  return reply.code(204).send()
}

export const removeFromWhitelist: Handler<{
  params: typeof WhitelistEntryParams
  response: { 204: z.ZodUndefined }
}> = async (request, reply) => {
  await request.rcon.whitelist.remove(request.params.steamId)
  return reply.code(204).send()
}
