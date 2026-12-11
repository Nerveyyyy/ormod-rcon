import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { z } from 'zod'
import { ServerParams } from '../../schemas.js'
import { AdminBody, AdminEntryParams, AdminsResponse } from './schemas.js'
import { getAdmins, removeAdmin, setAdmin } from './service.js'

const admins: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'getAdmins',
        tags: ['admins'],
        summary: 'List the game admins',
        params: ServerParams,
        response: { 200: AdminsResponse },
      },
    },
    getAdmins
  )

  fastify.post(
    '',
    {
      config: {
        permissions: { server: ['manage'] },
        audit: { action: 'admin.set', target: 'steamId' },
      },
      schema: {
        operationId: 'setAdmin',
        tags: ['admins'],
        summary: 'Give a player an admin level',
        params: ServerParams,
        body: AdminBody,
        response: { 204: z.undefined() },
      },
    },
    setAdmin
  )

  fastify.delete(
    '/:steamId',
    {
      config: {
        permissions: { server: ['manage'] },
        audit: { action: 'admin.remove', target: 'steamId' },
      },
      schema: {
        operationId: 'removeAdmin',
        tags: ['admins'],
        summary: 'Remove a player admin level',
        params: AdminEntryParams,
        response: { 204: z.undefined() },
      },
    },
    removeAdmin
  )
}

export default admins
