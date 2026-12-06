import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDatabase, runMigrations } from '@ormod/database'

const RUN = process.env.RUN_DB_TESTS === '1'

const journalPath = fileURLToPath(
  new URL(
    '../../../packages/database/migrations/meta/_journal.json',
    import.meta.url
  )
)

describe.skipIf(!RUN)('database runtime', () => {
  let pg: StartedPostgreSqlContainer

  beforeAll(async () => {
    const { PostgreSqlContainer } = await import('@testcontainers/postgresql')
    pg = await new PostgreSqlContainer('postgres:19-alpine')
      .withCommand(['postgres', '-c', 'timezone=Asia/Tokyo'])
      .start()
  }, 180_000)

  afterAll(async () => {
    await pg?.stop()
  })

  it('pins the session time zone to utc', async () => {
    const handle = await createDatabase({
      connectionString: pg.getConnectionUri(),
    })
    try {
      const [row] = await handle.pg`show timezone`
      expect(row?.TimeZone).toBe('UTC')
    } finally {
      await handle.pg.end()
    }
  })

  it('survives concurrent migration runners on an empty database', async () => {
    const url = pg.getConnectionUri()
    await Promise.all([
      runMigrations(url),
      runMigrations(url),
      runMigrations(url),
    ])

    const { entries } = JSON.parse(readFileSync(journalPath, 'utf8'))
    const handle = await createDatabase({ connectionString: url })
    try {
      const [row] = await handle.pg`
        select count(*)::int as n from drizzle.__drizzle_migrations
      `
      expect(row?.n).toBe(entries.length)
    } finally {
      await handle.pg.end()
    }
  })
})
