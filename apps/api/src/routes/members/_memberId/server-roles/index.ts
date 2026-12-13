import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { listServerRolesSchema, setServerRolesSchema } from './schemas.js'
import { listServerRoles, setServerRoles } from './service.js'

const serverRoles: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { member: ['update'] } },
      schema: {
        operationId: 'listServerRoles',
        tags: ['members'],
        summary: 'List the server roles of a member',
        ...listServerRolesSchema,
      },
    },
    listServerRoles
  )

  fastify.put(
    '',
    {
      config: {
        permissions: { member: ['update'] },
        audit: { action: 'member.set_server_roles', target: 'memberId' },
      },
      schema: {
        operationId: 'setServerRoles',
        tags: ['members'],
        summary: 'Replace the server roles of a member',
        ...setServerRolesSchema,
      },
    },
    setServerRoles
  )
}

export default serverRoles
