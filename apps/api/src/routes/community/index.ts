import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { getCommunitySchema, updateCommunitySchema } from './schemas.js'
import { getCommunity, updateCommunity } from './service.js'

const community: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { community: ['read'] } },
      schema: {
        operationId: 'getCommunity',
        tags: ['community'],
        summary: 'Get the community name, logo and player flag thresholds',
        ...getCommunitySchema,
      },
    },
    getCommunity
  )

  fastify.patch(
    '',
    {
      config: {
        permissions: { community: ['update'] },
        audit: { action: 'community.update' },
      },
      schema: {
        operationId: 'updateCommunity',
        tags: ['community'],
        summary: 'Change the community name, logo or player flag thresholds',
        ...updateCommunitySchema,
      },
    },
    updateCommunity
  )
}

export default community
