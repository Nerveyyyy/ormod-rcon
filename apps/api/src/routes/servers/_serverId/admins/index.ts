import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import {
  listAdminsSchema,
  removeAdminSchema,
  setAdminSchema,
} from './schemas.js'
import { listAdmins, removeAdmin, setAdmin } from './service.js'

const admins: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listAdmins',
        tags: ['admins'],
        summary: 'List the game admins',
        ...listAdminsSchema,
      },
    },
    listAdmins
  )

  fastify.post(
    '',
    {
      config: {
        permissions: { server: ['permissions'] },
        audit: { action: 'admin.set', target: 'steamId' },
      },
      schema: {
        operationId: 'setAdmin',
        tags: ['admins'],
        summary: 'Give a player an admin level',
        ...setAdminSchema,
      },
    },
    setAdmin
  )

  fastify.delete(
    '/:steamId',
    {
      config: {
        permissions: { server: ['permissions'] },
        audit: { action: 'admin.remove', target: 'steamId' },
      },
      schema: {
        operationId: 'removeAdmin',
        tags: ['admins'],
        summary: 'Remove a player admin level',
        ...removeAdminSchema,
      },
    },
    removeAdmin
  )
}

export default admins
