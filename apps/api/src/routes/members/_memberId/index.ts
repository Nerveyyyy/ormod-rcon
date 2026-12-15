import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { requirePasswordChangeSchema } from './schemas.js'
import { requirePasswordChange } from './service.js'

const member: FastifyPluginAsyncZod = async (fastify) => {
  fastify.post(
    '/require-password-change',
    {
      config: {
        permissions: { member: ['update'] },
        audit: { action: 'member.require_password_change', target: 'memberId' },
      },
      schema: {
        operationId: 'requirePasswordChange',
        tags: ['members'],
        summary: 'Make a member choose a new password before anything else',
        ...requirePasswordChangeSchema,
      },
    },
    requirePasswordChange
  )
}

export default member
