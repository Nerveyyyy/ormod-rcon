import { Writable } from 'node:stream'
import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql'
import { pino } from 'pino'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDatabase, runMigrations, user } from '@ormod/database'
import type { DatabaseHandle } from '@ormod/database'
import { loggerOptions } from '../src/lib/logger.js'

const RUN = process.env.RUN_DB_TESTS === '1'

describe.skipIf(!RUN)('error logging against postgres', () => {
  let pg: StartedPostgreSqlContainer
  let handle: DatabaseHandle

  beforeAll(async () => {
    const { PostgreSqlContainer } = await import('@testcontainers/postgresql')
    pg = await new PostgreSqlContainer('postgres:19-alpine').start()
    await runMigrations(pg.getConnectionUri())
    handle = await createDatabase({ connectionString: pg.getConnectionUri() })
  }, 180_000)

  afterAll(async () => {
    await handle?.pg.end()
    await pg?.stop()
  })

  it('keeps the values of a failed insert out of the log', async () => {
    const lines: string[] = []
    const stream = new Writable({
      write(chunk, _encoding, done) {
        lines.push(String(chunk))
        done()
      },
    })
    const { transport: _transport, ...options } = loggerOptions('info')
    const log = pino(options, stream)

    const row = {
      id: 'user-1',
      name: 'leaky-name-9f2',
      email: 'leaky-email-9f2@example.com',
    }
    await handle.db.insert(user).values(row)

    let failure: unknown
    try {
      await handle.db.insert(user).values({ ...row, id: 'user-2' })
    } catch (err) {
      failure = err
    }
    expect(failure).toBeDefined()
    log.error({ err: failure }, 'insert failed')

    const out = lines.join('')
    expect(out).toContain('Failed query')
    expect(out).not.toContain('leaky-email-9f2')
    expect(out).not.toContain('leaky-name-9f2')
  })
})
