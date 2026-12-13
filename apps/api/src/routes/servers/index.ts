import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import {
  createServerSchema,
  deleteServerSchema,
  getServerSchema,
  listServersSchema,
  updateServerSchema,
} from './schemas.js'
import {
  createServer,
  deleteServer,
  getServer,
  listServers,
  updateServer,
} from './service.js'

// create and update take the RCON password and delete removes the server, so
// they stay dashboard-only: no operationId, so no MCP tool
const servers: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { community: ['read'] } },
      schema: {
        operationId: 'listServers',
        tags: ['servers'],
        summary: 'List servers',
        ...listServersSchema,
      },
    },
    listServers
  )

  fastify.post(
    '',
    {
      config: {
        permissions: { server: ['create'] },
        audit: { action: 'server.create', target: 'id', label: 'name' },
      },
      schema: {
        tags: ['servers'],
        summary: 'Add a server',
        ...createServerSchema,
      },
    },
    createServer
  )

  fastify.get(
    '/:serverId',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'getServer',
        tags: ['servers'],
        summary: 'Get a server',
        ...getServerSchema,
      },
    },
    getServer
  )

  fastify.patch(
    '/:serverId',
    {
      config: {
        permissions: { server: ['update'] },
        audit: { action: 'server.update', target: 'serverId', label: 'name' },
      },
      schema: {
        tags: ['servers'],
        summary: 'Update a server',
        ...updateServerSchema,
      },
    },
    updateServer
  )

  fastify.delete(
    '/:serverId',
    {
      config: {
        permissions: { server: ['delete'] },
        audit: {
          action: 'server.delete',
          target: 'serverId',
          label: 'name',
        },
      },
      schema: {
        tags: ['servers'],
        summary: 'Delete a server',
        ...deleteServerSchema,
      },
    },
    deleteServer
  )
}

export default servers
