import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { z } from 'zod'
import {
  CreateServerBody,
  ListServersQuery,
  Server,
  ServerPage,
  ServerParams,
  UpdateServerBody,
} from './schemas.js'
import {
  createServer,
  deleteServer,
  getServer,
  listServers,
  updateServer,
} from './service.js'

const servers: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listServers',
        tags: ['servers'],
        summary: 'List servers',
        querystring: ListServersQuery,
        response: { 200: ServerPage },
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
        body: CreateServerBody,
        response: { 201: Server },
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
        params: ServerParams,
        response: { 200: Server },
      },
    },
    getServer
  )

  fastify.patch(
    '/:serverId',
    {
      config: {
        permissions: { server: ['update'] },
        audit: {
          action: 'server.update',
          target: 'serverId',
          label: 'name',
        },
      },
      schema: {
        tags: ['servers'],
        summary: 'Update a server',
        params: ServerParams,
        body: UpdateServerBody,
        response: { 200: Server },
      },
    },
    updateServer
  )

  fastify.delete(
    '/:serverId',
    {
      config: {
        permissions: { server: ['delete'] },
        audit: { action: 'server.delete', target: 'serverId' },
      },
      schema: {
        tags: ['servers'],
        summary: 'Delete a server',
        params: ServerParams,
        response: { 204: z.undefined() },
      },
    },
    deleteServer
  )
}

export default servers
