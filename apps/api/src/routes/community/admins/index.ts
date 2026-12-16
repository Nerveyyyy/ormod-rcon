import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import {
  listCommunityAdminsSchema,
  removeCommunityAdminSchema,
  setCommunityAdminSchema,
} from './schemas.js'
import {
  listCommunityAdmins,
  removeCommunityAdmin,
  setCommunityAdmin,
} from './service.js'

const communityAdmins: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { server: ['permissions'] } },
      schema: {
        operationId: 'listCommunityAdmins',
        tags: ['community'],
        summary: 'List the in-game admins of every server',
        ...listCommunityAdminsSchema,
      },
    },
    listCommunityAdmins
  )

  fastify.put(
    '/:steamId',
    {
      config: {
        permissions: { server: ['permissions'] },
        audit: { action: 'community_admin.set', target: 'steamId' },
      },
      schema: {
        operationId: 'setCommunityAdmin',
        tags: ['community'],
        summary: 'Give a player an in-game admin level on every server',
        ...setCommunityAdminSchema,
      },
    },
    setCommunityAdmin
  )

  fastify.delete(
    '/:steamId',
    {
      config: {
        permissions: { server: ['permissions'] },
        audit: { action: 'community_admin.remove', target: 'steamId' },
      },
      schema: {
        operationId: 'removeCommunityAdmin',
        tags: ['community'],
        summary: 'Remove a player in-game admin level from every server',
        ...removeCommunityAdminSchema,
      },
    },
    removeCommunityAdmin
  )
}

export default communityAdmins
