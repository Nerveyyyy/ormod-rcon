import type { Handler } from '../../../../lib/server.js'
import type {
  addToWhitelistSchema,
  listWhitelistSchema,
  removeFromWhitelistSchema,
} from './schemas.js'

export const listWhitelist: Handler<typeof listWhitelistSchema> = async (
  request
) => {
  return request.rcon.whitelist.list()
}

export const addToWhitelist: Handler<typeof addToWhitelistSchema> = async (
  request,
  reply
) => {
  await request.rcon.whitelist.add(request.body.steamId)
  return reply.code(204).send()
}

export const removeFromWhitelist: Handler<
  typeof removeFromWhitelistSchema
> = async (request, reply) => {
  await request.rcon.whitelist.remove(request.params.steamId)
  return reply.code(204).send()
}
