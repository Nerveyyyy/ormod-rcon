import { once } from 'node:events'
import type { Redis } from '@ormod/redis'
import { createRedisClient } from '@ormod/redis'
import fp from 'fastify-plugin'

declare module 'fastify' {
  interface FastifyInstance {
    redis: Redis
  }
}

export default fp(
  async (fastify) => {
    let down = false
    const handle = createRedisClient(fastify.config.REDIS_URL, {
      connectTimeout: 500,
      // commands fail at once while disconnected instead of queueing
      enableOfflineQueue: false,
      // covers a connection that is open but never answers; expired timers run
      // before socket reads, so a blocked loop shorter than under-pressure's 1s
      // limit must not fail a reply that already arrived
      commandTimeout: 1_000,
      onError: (err) => {
        if (!down) {
          down = true
          fastify.log.error({ err }, 'redis is unreachable')
        }
      },
    })
    const { client } = handle
    client.on('ready', () => {
      if (down) {
        down = false
        fastify.log.info('redis is reachable again')
      }
    })
    fastify.addHook('onClose', async () => {
      try {
        await handle.close()
      } catch {
        // QUIT cannot be sent while redis is down
        client.disconnect()
      }
    })

    // the offline queue is off, so wait for the first connect or the first
    // requests after boot would be refused
    try {
      await once(client, 'ready', { signal: AbortSignal.timeout(2_000) })
    } catch {
      // boot goes on without redis, requests fail until it is back
    }

    fastify.decorate('redis', client)
  },
  { name: 'redis', dependencies: ['@fastify/env'] }
)
