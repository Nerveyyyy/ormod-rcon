#!/usr/bin/env node
import { createDatabase } from '@ormod/database'
import { backfillHits } from '#rcon/combat-log.js'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  console.error('DATABASE_URL is not set')
  process.exit(1)
}

let exitCode = 0
const handle = await createDatabase({ connectionString: databaseUrl, max: 2 })
try {
  console.log(await backfillHits(handle.db))
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err))
  exitCode = 1
} finally {
  // the outcome is already printed and the exit code set
  await handle.pg.end({ timeout: 5 }).catch(() => {})
}
process.exit(exitCode)
