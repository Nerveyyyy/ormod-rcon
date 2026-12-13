import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import {
  banPlayerSchema,
  getBanSchema,
  liftBanSchema,
  listBansSchema,
} from './schemas.js'
import { banPlayer, getBan, liftBan, listBans } from './service.js'

const bans: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { ban: ['read'] } },
      schema: {
        operationId: 'listBans',
        tags: ['bans'],
        summary: 'List bans',
        ...listBansSchema,
      },
    },
    listBans
  )

  fastify.post(
    '',
    {
      config: {
        permissions: { ban: ['create'] },
        audit: { action: 'ban.create', target: 'steamId' },
      },
      schema: {
        operationId: 'banPlayer',
        tags: ['bans'],
        summary: 'Ban a player',
        ...banPlayerSchema,
      },
    },
    banPlayer
  )

  fastify.get(
    '/:banId',
    {
      config: { permissions: { ban: ['read'] } },
      schema: {
        operationId: 'getBan',
        tags: ['bans'],
        summary: 'Get a ban',
        ...getBanSchema,
      },
    },
    getBan
  )

  fastify.post(
    '/:banId/lift',
    {
      config: {
        permissions: { ban: ['lift'] },
        audit: { action: 'ban.lift', target: 'banId', label: 'steamId' },
      },
      schema: {
        operationId: 'liftBan',
        tags: ['bans'],
        summary: 'Lift a ban',
        ...liftBanSchema,
      },
    },
    liftBan
  )
}

export default bans
