import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import type { StartedRedisContainer } from '@testcontainers/redis'
import type { TestProject } from 'vitest/node'

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string
    redisUrl: string
  }
}

export const TEMPLATE_DATABASE = 'ormod_template'

// One postgres and one redis for the whole run. Each integration file clones
// the migrated template into its own database.
export default async (project: TestProject) => {
  if (process.env.RUN_DB_TESTS !== '1') return
  const { PostgreSqlContainer } = await import('@testcontainers/postgresql')
  const { RedisContainer } = await import('@testcontainers/redis')
  const { runMigrations } = await import('@ormod/database')

  let pg: StartedPostgreSqlContainer | undefined
  let redis: StartedRedisContainer | undefined
  const stop = async () => {
    await pg?.stop()
    await redis?.stop()
  }
  try {
    pg = await new PostgreSqlContainer('postgres:19-alpine')
      .withDatabase(TEMPLATE_DATABASE)
      .start()
    redis = await new RedisContainer('redis:8-alpine').start()
    await runMigrations(pg.getConnectionUri())
  } catch (error) {
    await stop()
    throw error
  }
  project.provide('databaseUrl', pg.getConnectionUri())
  project.provide('redisUrl', redis.getConnectionUrl())
  return stop
}
