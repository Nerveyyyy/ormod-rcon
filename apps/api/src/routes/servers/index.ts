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
    async (request) => {
      return listServers(fastify, request.organizationId!, request.query)
    }
  )

  fastify.post(
    '',
    {
      config: { permissions: { server: ['create'] } },
      schema: {
        tags: ['servers'],
        summary: 'Add a server',
        body: CreateServerBody,
        response: { 201: Server },
      },
    },
    async (request, reply) => {
      const created = await createServer(
        fastify,
        request.organizationId!,
        request.body
      )
      return reply.code(201).send(created)
    }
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
    async (request) => {
      return getServer(
        fastify,
        request.organizationId!,
        request.params.serverId
      )
    }
  )

  fastify.patch(
    '/:serverId',
    {
      config: { permissions: { server: ['update'] } },
      schema: {
        tags: ['servers'],
        summary: 'Update a server',
        params: ServerParams,
        body: UpdateServerBody,
        response: { 200: Server },
      },
    },
    async (request) => {
      return updateServer(
        fastify,
        request.organizationId!,
        request.params.serverId,
        request.body
      )
    }
  )

  fastify.delete(
    '/:serverId',
    {
      config: { permissions: { server: ['delete'] } },
      schema: {
        tags: ['servers'],
        summary: 'Delete a server',
        params: ServerParams,
        response: { 204: z.undefined() },
      },
    },
    async (request, reply) => {
      await deleteServer(
        fastify,
        request.organizationId!,
        request.params.serverId
      )
      return reply.code(204).send()
    }
  )
}

export default servers
