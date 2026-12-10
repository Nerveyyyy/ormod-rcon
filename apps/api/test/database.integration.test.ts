import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { createDatabase, runMigrations } from '@ormod/database'
import { createTestDatabase } from './helpers/integration.js'

const RUN = process.env.RUN_DB_TESTS === '1'

const journalPath = fileURLToPath(
  new URL(
    '../../../packages/database/migrations/meta/_journal.json',
    import.meta.url
  )
)

describe.skipIf(!RUN)('database runtime', () => {
  let url = ''

  // empty, and with a default time zone the client has to override
  beforeAll(async () => {
    url = await createTestDatabase('template0')
    const { pg } = await createDatabase({ connectionString: url, max: 1 })
    try {
      const name = new URL(url).pathname.slice(1)
      await pg.unsafe(`alter database ${name} set timezone to 'Asia/Tokyo'`)
    } finally {
      await pg.end()
    }
  }, 180_000)

  it('pins the session time zone to utc', async () => {
    const handle = await createDatabase({ connectionString: url })
    try {
      const [row] = await handle.pg`show timezone`
      expect(row?.TimeZone).toBe('UTC')
    } finally {
      await handle.pg.end()
    }
  })

  it('survives concurrent migration runners on an empty database', async () => {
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
