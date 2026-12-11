import type { FastifyInstance } from 'fastify'
import fp from 'fastify-plugin'
import { Rcon, type RconOptions } from 'ormod-rcon'
import { noHandlers, RconManager } from '../../rcon/manager.js'
import { retentionOf } from '../../rcon/timeseries.js'

export interface RconPluginOptions {
  createRcon?: (options: RconOptions) => Rcon
  infoIntervalMs?: number
}

declare module 'fastify' {
  interface FastifyInstance {
    rcon: RconManager
  }
}

export default fp<RconPluginOptions>(
  async (fastify: FastifyInstance, opts) => {
    const manager = new RconManager({
      db: fastify.db,
      redis: fastify.redis,
      encrypter: fastify.encrypter,
      log: fastify.log,
      createRcon: opts.createRcon ?? ((options) => new Rcon(options)),
      infoIntervalMs: opts.infoIntervalMs ?? 5_000,
      retention: retentionOf(fastify.config),
      handlers: noHandlers,
    })
    fastify.decorate('rcon', manager)
    fastify.addHook('onReady', async () => {
      await manager.boot()
    })
    fastify.addHook('onClose', async () => {
      manager.close()
    })
  },
  { name: 'rcon', dependencies: ['database', 'crypto', 'redis'] }
)
