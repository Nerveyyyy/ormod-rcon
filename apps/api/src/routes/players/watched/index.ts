import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import {
  getWatchedPlayerSchema,
  listWatchedPlayersSchema,
  unwatchPlayerSchema,
  updateWatchedPlayerSchema,
  watchPlayerSchema,
} from './schemas.js'
import {
  getWatchedPlayer,
  listWatchedPlayers,
  unwatchPlayer,
  updateWatchedPlayer,
  watchPlayer,
} from './service.js'

const watched: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { player: ['read'] } },
      schema: {
        operationId: 'listWatchedPlayers',
        tags: ['players'],
        summary: 'List the watched players',
        ...listWatchedPlayersSchema,
      },
    },
    listWatchedPlayers
  )

  fastify.get(
    '/:steamId',
    {
      config: { permissions: { player: ['read'] } },
      schema: {
        operationId: 'getWatchedPlayer',
        tags: ['players'],
        summary: 'Get a watched player',
        ...getWatchedPlayerSchema,
      },
    },
    getWatchedPlayer
  )

  fastify.post(
    '',
    {
      config: {
        permissions: { server: ['operate'] },
        audit: { action: 'player.watch', target: 'steamId' },
      },
      schema: {
        operationId: 'watchPlayer',
        tags: ['players'],
        summary: 'Add a player to the watch list',
        ...watchPlayerSchema,
      },
    },
    watchPlayer
  )

  fastify.patch(
    '/:steamId',
    {
      config: {
        permissions: { server: ['operate'] },
        audit: { action: 'player.update_watch', target: 'steamId' },
      },
      schema: {
        operationId: 'updateWatchedPlayer',
        tags: ['players'],
        summary: 'Change the reason or servers of a watched player',
        ...updateWatchedPlayerSchema,
      },
    },
    updateWatchedPlayer
  )

  fastify.delete(
    '/:steamId',
    {
      config: {
        permissions: { server: ['operate'] },
        audit: { action: 'player.unwatch', target: 'steamId' },
      },
      schema: {
        operationId: 'unwatchPlayer',
        tags: ['players'],
        summary: 'Remove a player from the watch list',
        ...unwatchPlayerSchema,
      },
    },
    unwatchPlayer
  )
}

export default watched
