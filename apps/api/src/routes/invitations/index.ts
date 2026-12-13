import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { getInvitationSchema } from './schemas.js'
import { getInvitation } from './service.js'

const invitations: FastifyPluginAsyncZod = async (fastify) => {
  // the invite page reads this signed out, so the link's id is the only key
  fastify.get(
    '/:invitationId',
    {
      config: {
        public: true,
        rateLimit: { max: 30, timeWindow: '1 minute' },
      },
      schema: { hide: true, ...getInvitationSchema },
    },
    getInvitation
  )
}

export default invitations
