#!/usr/bin/env node
import { resetOwnerPassword } from '../reset-owner-password.js'
import { createAuth } from '../create-auth.js'
import { createDatabase } from '@ormod/database'
import { createRedisClient } from '@ormod/redis'

const required = (name: string): string => {
  const value = process.env[name]
  if (!value) {
    console.error(`${name} is not set`)
    process.exit(1)
  }
  return value
}

const databaseUrl = required('DATABASE_URL')
const redisUrl = required('REDIS_URL')
const secret = required('BETTER_AUTH_SECRET')
const publicUrl = required('PUBLIC_URL')

let exitCode = 0
const handle = await createDatabase({ connectionString: databaseUrl, max: 2 })
const redis = createRedisClient(redisUrl, {
  onError: () => {
    // a failed command rejects below, so the error event adds nothing
  },
})

try {
  const auth = createAuth({
    db: handle.db,
    secret,
    baseURL: publicUrl,
    trustedOrigins: [publicUrl],
    redisClient: redis.client,
  })
  const { email, password } = await resetOwnerPassword(
    auth,
    handle.db,
    process.argv[2]
  )
  console.log(`email: ${email}`)
  console.log(`one-time password: ${password}`)
  console.log(
    '2FA and passkeys were removed. Set them up again after signing in.'
  )
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err))
  exitCode = 1
} finally {
  // the outcome is already printed and the exit code set, so a failed close
  // changes nothing
  await redis.close().catch(() => {})
  await handle.pg.end({ timeout: 5 }).catch(() => {})
}
process.exit(exitCode)
