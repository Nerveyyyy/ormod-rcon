import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import {
  Ban,
  BanPage,
  BanParams,
  CreateBanBody,
  LiftBanBody,
  ListBansQuery,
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
        querystring: ListBansQuery,
        response: { 200: BanPage },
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
        body: CreateBanBody,
        response: { 201: Ban },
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
        params: BanParams,
        response: { 200: Ban },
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
        params: BanParams,
        body: LiftBanBody.nullish(),
        response: { 200: Ban },
      },
    },
    liftBan
  )
}

export default bans
