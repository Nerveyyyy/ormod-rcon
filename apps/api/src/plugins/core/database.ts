import type { DbClient } from '@ormod/database'
import { createDatabase, runMigrations } from '@ormod/database'
import fp from 'fastify-plugin'

declare module 'fastify' {
  interface FastifyInstance {
    db: DbClient
  }
}

export default fp(
  async (fastify) => {
    const connectionString = fastify.config.DATABASE_URL
    await runMigrations(connectionString)
    const { db, pg } = await createDatabase({ connectionString })
    fastify.decorate('db', db)
    fastify.addHook('onClose', async () => {
      await pg.end()
    })
  },
  { name: 'database', dependencies: ['@fastify/env'] }
)
