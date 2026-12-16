import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import {
  deleteMapSchema,
  getMapFileSchema,
  listMapsSchema,
  uploadMapSchema,
} from './schemas.js'
import { deleteMap, getMapFile, listMaps, uploadMap } from './service.js'

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024

const maps: FastifyPluginAsyncZod = async (fastify) => {
  fastify.addContentTypeParser(
    'application/gzip',
    { parseAs: 'buffer', bodyLimit: MAX_UPLOAD_BYTES },
    (_request, body, done) => {
      done(null, body)
    }
  )

  fastify.get(
    '',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listMaps',
        tags: ['maps'],
        summary: 'List the world maps of the community',
        ...listMapsSchema,
      },
    },
    listMaps
  )

  // no operationId: the body is a gzip file, not a call for the MCP tools
  fastify.get(
    '/:seed/file',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        tags: ['maps'],
        summary: 'Download a world map file',
        ...getMapFileSchema,
      },
    },
    getMapFile
  )

  fastify.put(
    '',
    {
      bodyLimit: MAX_UPLOAD_BYTES,
      config: {
        permissions: { community: ['update'] },
        audit: { action: 'map.upload', target: 'seed' },
      },
      schema: {
        tags: ['maps'],
        summary: 'Upload a world map file',
        ...uploadMapSchema,
      },
    },
    uploadMap
  )

  fastify.delete(
    '/:seed',
    {
      config: {
        permissions: { community: ['update'] },
        audit: { action: 'map.delete', target: 'seed' },
      },
      schema: {
        operationId: 'deleteMap',
        tags: ['maps'],
        summary: 'Remove a world map',
        ...deleteMapSchema,
      },
    },
    deleteMap
  )
}

export default maps
