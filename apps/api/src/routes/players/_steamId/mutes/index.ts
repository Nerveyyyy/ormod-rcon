import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import {
  listMutesSchema,
  mutePlayerSchema,
  unmutePlayerSchema,
} from './schemas.js'
import { listMutes, mutePlayer, unmutePlayer } from './service.js'

const mutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listMutes',
        tags: ['players'],
        summary: 'List the servers a player is muted on',
        ...listMutesSchema,
      },
    },
    listMutes
  )

  fastify.post(
    '',
    {
      config: {
        permissions: { server: ['operate'] },
        audit: { action: 'player.mute', target: 'steamId' },
      },
      schema: {
        operationId: 'mutePlayer',
        tags: ['players'],
        summary: 'Mute a player on one or more servers',
        ...mutePlayerSchema,
      },
    },
    mutePlayer
  )

  fastify.post(
    '/lift',
    {
      config: {
        permissions: { server: ['operate'] },
        audit: { action: 'player.unmute', target: 'steamId' },
      },
      schema: {
        operationId: 'unmutePlayer',
        tags: ['players'],
        summary: 'Unmute a player on one or more servers',
        ...unmutePlayerSchema,
      },
    },
    unmutePlayer
  )
}

export default mutes
