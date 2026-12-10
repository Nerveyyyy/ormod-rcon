import { fileURLToPath } from 'node:url'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'

const migrationsFolder = fileURLToPath(
  new URL('../migrations', import.meta.url)
)

const MIGRATION_LOCK_ID = 7_265_001

export const runMigrations = async (
  connectionString: string
): Promise<void> => {
  // re-runs only produce "already exists, skipping" notices
  const sql = postgres(connectionString, { max: 1, onnotice: () => {} })
  try {
    await sql`select pg_advisory_lock(${MIGRATION_LOCK_ID})`
    try {
      await migrate(drizzle(sql), {
        migrationsFolder,
        migrationsTable: 'ormod_migrations',
      })
    } finally {
      // a dropped connection already released the lock, and a throw here
      // would hide the migration error
      await sql`select pg_advisory_unlock(${MIGRATION_LOCK_ID})`.catch(() => {})
    }
  } finally {
    await sql.end()
  }
}
