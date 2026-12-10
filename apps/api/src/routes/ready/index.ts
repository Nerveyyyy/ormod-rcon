import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { Ready } from './schemas.js'

const PROBE_TIMEOUT_MS = 2_000

const ready: FastifyPluginAsyncZod = async (fastify) => {
  const databaseUp = async (): Promise<boolean> => {
    let timer: NodeJS.Timeout | undefined
    try {
      // connect_timeout bounds a new connection, not a pooled one that went silent
      await Promise.race([
        fastify.db.$client`select 1`,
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

  const redisUp = async (): Promise<boolean> => {
    try {
      await fastify.redis.ping()
      return true
    } catch {
      // any failure to answer a ping means redis is down
      return false
    }
  }

  fastify.get(
    '',
    {
      config: { public: true },
      schema: {
        hide: true,
        response: { 200: Ready, 503: Ready },
      },
    },
    async (_request, reply) => {
      const [database, redis] = await Promise.all([databaseUp(), redisUp()])
      const up = database && redis
      return reply.code(up ? 200 : 503).send({
        status: up ? 'ready' : 'unavailable',
        database,
        redis,
        server:
          process.env.NODE_ENV === 'development'
            ? fastify.memoryUsage()
            : undefined,
      })
    }
  )
}

export default ready
