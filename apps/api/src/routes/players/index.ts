import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { getPlayerSchema, listPlayersSchema } from './schemas.js'
import { getPlayer, listPlayers } from './service.js'

const players: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { player: ['read'] } },
      schema: {
        operationId: 'listPlayers',
        tags: ['players'],
        summary: 'List players, searching by name, past name, SteamID or IP',
        ...listPlayersSchema,
      },
    },
    listPlayers
  )

  fastify.get(
    '/:steamId',
    {
      config: { permissions: { player: ['read'] } },
      schema: {
        operationId: 'getPlayer',
        tags: ['players'],
        summary: 'Get a player profile',
        ...getPlayerSchema,
      },
    },
    getPlayer
  )
}

export default players
