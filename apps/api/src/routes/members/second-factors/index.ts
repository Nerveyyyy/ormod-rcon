import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { listSecondFactorsSchema } from './schemas.js'
import { listSecondFactors } from './service.js'

const secondFactors: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { member: ['update'] } },
      schema: {
        operationId: 'listSecondFactors',
        tags: ['members'],
        summary: 'List which members have 2FA or a passkey',
        ...listSecondFactorsSchema,
      },
    },
    listSecondFactors
  )
}

export default secondFactors
