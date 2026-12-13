import type { SecretEncrypter } from '@ormod/database'
import { createEncrypter, loadMasterKeyFromEnv } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import fp from 'fastify-plugin'

declare module 'fastify' {
  interface FastifyInstance {
    encrypter: SecretEncrypter
  }
}

export default fp(
  async (fastify: FastifyInstance) => {
    fastify.decorate(
      'encrypter',
      createEncrypter(loadMasterKeyFromEnv(fastify.config.ORMOD_SECRET_KEY))
    )
  },
  { name: 'crypto' }
)
