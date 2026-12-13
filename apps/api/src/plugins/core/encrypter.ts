import type { SecretEncrypter } from '@ormod/database'
import { createEncrypter, loadMasterKeyFromEnv } from '@ormod/database'
import fp from 'fastify-plugin'

declare module 'fastify' {
  interface FastifyInstance {
    encrypter: SecretEncrypter
  }
}

export default fp(
  async (fastify) => {
    fastify.decorate(
      'encrypter',
      createEncrypter(loadMasterKeyFromEnv(fastify.config.ORMOD_SECRET_KEY))
    )
  },
  { name: 'encrypter', dependencies: ['@fastify/env'] }
)
