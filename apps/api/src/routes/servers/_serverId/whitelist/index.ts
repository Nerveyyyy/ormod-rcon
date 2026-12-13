import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import {
  addToWhitelistSchema,
  listWhitelistSchema,
  removeFromWhitelistSchema,
} from './schemas.js'
import {
  addToWhitelist,
  listWhitelist,
  removeFromWhitelist,
} from './service.js'

const whitelist: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listWhitelist',
        tags: ['whitelist'],
        summary: 'Get the whitelist',
        ...listWhitelistSchema,
      },
    },
    listWhitelist
  )

  fastify.post(
    '',
    {
      config: {
        permissions: { server: ['manage'] },
        audit: { action: 'whitelist.add', target: 'steamId' },
      },
      schema: {
        operationId: 'addToWhitelist',
        tags: ['whitelist'],
        summary: 'Add a player to the whitelist',
        ...addToWhitelistSchema,
      },
    },
    addToWhitelist
  )

  fastify.delete(
    '/:steamId',
    {
      config: {
        permissions: { server: ['manage'] },
        audit: { action: 'whitelist.remove', target: 'steamId' },
      },
      schema: {
        operationId: 'removeFromWhitelist',
        tags: ['whitelist'],
        summary: 'Remove a player from the whitelist',
        ...removeFromWhitelistSchema,
      },
    },
    removeFromWhitelist
  )
}

export default whitelist
