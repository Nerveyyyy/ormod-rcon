import type { DbClient } from '@ormod/database'
import type { Redis } from '@ormod/redis'
import type { FastifyBaseLogger } from 'fastify'
import type { Events } from 'ormod-rcon'
import type { Live } from '../live.js'
import type { RconContext } from '../manager.js'

export interface IngestDeps {
  db: DbClient
  redis: Redis
  log: FastifyBaseLogger
  live: Live
}

// server.frames goes straight to TimeSeries in the manager
type IngestEventName = Exclude<
  keyof Events,
  'server.frames' | 'base.auth' | 'base.clear'
>

export type EventHandlers = {
  [K in IngestEventName]: (
    ctx: RconContext,
    event: Events[K],
    at: Date,
    id: string
  ) => Promise<void> | void
}
