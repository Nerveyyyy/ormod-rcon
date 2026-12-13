import type { DbClient } from '@ormod/database'
import type { Redis } from '@ormod/redis'
import type { Handler } from '../../lib/server.js'
import type { getReadySchema } from './schemas.js'

const PROBE_TIMEOUT_MS = 2_000

const databaseUp = async (db: DbClient): Promise<boolean> => {
  let timer: NodeJS.Timeout | undefined
  try {
    // connect_timeout bounds a new connection, not a pooled one that went silent
    await Promise.race([
      db.$client`select 1`,
      new Promise((_resolve, reject) => {
        timer = setTimeout(reject, PROBE_TIMEOUT_MS, new Error('timeout'))
      }),
    ])
    return true
  } catch {
    // any failure to answer a trivial query means the database is down
    return false
  } finally {
    clearTimeout(timer)
  }
}

const redisUp = async (redis: Redis): Promise<boolean> => {
  try {
    await redis.ping()
    return true
  } catch {
    // any failure to answer a ping means redis is down
    return false
  }
}

export const getReady: Handler<typeof getReadySchema> = async (
  request,
  reply
) => {
  const { db, redis, config } = request.server
  const [database, redisOk] = await Promise.all([
    databaseUp(db),
    redisUp(redis),
  ])
  const up = database && redisOk
  return reply.code(up ? 200 : 503).send({
    status: up ? 'ready' : 'unavailable',
    database,
    redis: redisOk,
    server:
      config.NODE_ENV === 'development'
        ? request.server.memoryUsage()
        : undefined,
  })
}
