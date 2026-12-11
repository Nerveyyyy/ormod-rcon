import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { z } from 'zod'
import { ServerParams } from '../../schemas.js'
import {
  WhitelistBody,
  WhitelistEntryParams,
  WhitelistResponse,
} from './schemas.js'
import { addToWhitelist, getWhitelist, removeFromWhitelist } from './service.js'

const whitelist: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'getWhitelist',
        tags: ['whitelist'],
        summary: 'Get the whitelist',
        params: ServerParams,
        response: { 200: WhitelistResponse },
      },
    },
    getWhitelist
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
        params: ServerParams,
        body: WhitelistBody,
        response: { 204: z.undefined() },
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
        params: WhitelistEntryParams,
        response: { 204: z.undefined() },
      },
    },
    removeFromWhitelist
  )
}

export default whitelist
