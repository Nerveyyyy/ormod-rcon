import type { FastifyRequest } from 'fastify'
import fp from 'fastify-plugin'
import type { RconOptions } from 'ormod-rcon'
import { Rcon } from 'ormod-rcon'
import { createIngest } from '#rcon/ingest/index.js'
import type { Live } from '#rcon/live.js'
import { createLive } from '#rcon/live.js'
import { RconManager } from '#rcon/manager.js'
import { INFO_INTERVAL_MS, retentionOf } from '#rcon/timeseries.js'

const PLAYERS_INTERVAL_MS = 10_000

export interface RconPluginOptions {
  createRcon?: (options: RconOptions) => Rcon
  infoIntervalMs?: number
  playersIntervalMs?: number
}

declare module 'fastify' {
  interface FastifyInstance {
    rcon: RconManager
    live: Live
  }
  interface FastifyRequest {
    rcon: Rcon
  }
}

export default fp<RconPluginOptions>(
  async (fastify, opts) => {
    const live = createLive()
    const manager = new RconManager({
      db: fastify.db,
      redis: fastify.redis,
      encrypter: fastify.encrypter,
      log: fastify.log,
      createRcon:
        opts.createRcon ??
        ((options) => {
          return new Rcon(options)
        }),
      infoIntervalMs: opts.infoIntervalMs ?? INFO_INTERVAL_MS,
      playersIntervalMs: opts.playersIntervalMs ?? PLAYERS_INTERVAL_MS,
      retention: retentionOf(fastify.config),
      handlers: createIngest({
        db: fastify.db,
        redis: fastify.redis,
        log: fastify.log,
        live,
      }),
    })
    manager.on('status', (payload) => {
      live.emit('status', payload)
    })
    fastify.decorate('rcon', manager)
    fastify.decorate('live', live)
    fastify.decorateRequest('rcon', {
      getter(this: FastifyRequest): Rcon {
        // fastify types a getter's this with default generics, so no Params
        const { serverId } = this.params as { serverId: string }
        return this.server.rcon.client(serverId, this.member.organizationId)
      },
    })
    fastify.addHook('onReady', async () => {
      await manager.boot()
    })
    fastify.addHook('onClose', async () => {
      manager.close()
    })
  },
  {
    name: 'rcon',
    dependencies: [
      '@fastify/env',
      'database',
      'encrypter',
      'redis',
      'request-pipeline',
    ],
  }
)
