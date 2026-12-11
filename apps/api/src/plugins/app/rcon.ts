import { EventEmitter } from 'node:events'
import {
  and,
  connectionGap,
  type DbClient,
  eq,
  isNull,
  type SecretEncrypter,
  server,
} from '@ormod/database'
import type { Redis } from '@ormod/redis'
import type { FastifyBaseLogger, FastifyInstance } from 'fastify'
import fp from 'fastify-plugin'
import {
  type DisconnectCode,
  type Events,
  type GameEvent,
  Rcon,
  type RconOptions,
  type ServerInfo,
} from 'ormod-rcon'
import type { ConnectionStatus } from '../../routes/servers/schemas.js'
import {
  ensureSeries,
  type Retention,
  retentionOf,
  writeFrames,
  writeInfo,
} from '../../lib/timeseries.js'

export type ManagedServer = typeof server.$inferSelect

export interface RconPluginOptions {
  createRcon?: (options: RconOptions) => Rcon
  infoIntervalMs?: number
}

interface ManagerEvents {
  event: [{ serverId: string; event: GameEvent; timestamp: string; id: string }]
  status: [{ serverId: string; status: ConnectionStatus }]
}

interface Connection {
  id: string
  settings: RconOptions & { enabled: boolean }
  status: ConnectionStatus
  rcon?: Rcon
  infoTimer?: NodeJS.Timeout
  infoRunning: boolean
  shutdownSeen: boolean
  // name, version and max players as last stored, so serverinfo only writes changes
  reported: string
  // redis writes that are failing right now, so each outage logs once
  failing: Set<string>
  // gap writes for one server run in order
  gapWrites: Promise<void>
}

interface Deps {
  db: DbClient
  redis: Redis
  encrypter: SecretEncrypter
  log: FastifyBaseLogger
  createRcon: (options: RconOptions) => Rcon
  infoIntervalMs: number
  retention: Retention
}

const reportedOf = (
  name: string | null,
  version: string | null,
  max: number | null
) => {
  return JSON.stringify([name, version, max])
}

export class RconManager extends EventEmitter<ManagerEvents> {
  private readonly connections = new Map<string, Connection>()

  constructor(private readonly deps: Deps) {
    super()
  }

  async boot(): Promise<void> {
    const { db, redis, retention, log } = this.deps
    const rows = await db.select().from(server).where(eq(server.enabled, true))
    for (const row of rows) {
      try {
        await ensureSeries(redis, row.id, retention)
      } catch (err) {
        log.error({ err, serverId: row.id }, 'could not prepare metric series')
      }
      try {
        this.add(row)
      } catch (err) {
        log.error({ err, serverId: row.id }, 'could not start rcon connection')
      }
    }
  }

  add(row: ManagedServer): void {
    this.remove(row.id)
    const conn: Connection = {
      id: row.id,
      settings: this.settingsOf(row),
      status: { state: 'disabled', lastError: null },
      infoRunning: false,
      shutdownSeen: false,
      reported: reportedOf(
        row.reportedName,
        row.reportedVersion,
        row.maxPlayers
      ),
      failing: new Set(),
      gapWrites: Promise.resolve(),
    }
    this.connections.set(row.id, conn)
    if (conn.settings.enabled) this.start(conn)
  }

  update(row: ManagedServer): void {
    const conn = this.connections.get(row.id)
    if (!conn) {
      this.add(row)
      return
    }
    const next = this.settingsOf(row)
    const old = conn.settings
    const unchanged =
      old.host === next.host &&
      old.port === next.port &&
      old.password === next.password &&
      old.secure === next.secure &&
      old.enabled === next.enabled
    if (unchanged) return

    this.stop(conn)
    conn.settings = next
    if (next.enabled) {
      this.start(conn)
    } else {
      this.setStatus(conn, 'disabled')
    }
  }

  remove(serverId: string): void {
    const conn = this.connections.get(serverId)
    if (!conn) return
    this.stop(conn)
    this.connections.delete(serverId)
  }

  status(serverId: string): ConnectionStatus {
    const conn = this.connections.get(serverId)
    return conn?.status ?? { state: 'disabled', lastError: null }
  }

  statuses(): Map<string, ConnectionStatus> {
    return new Map([...this.connections].map(([id, conn]) => [id, conn.status]))
  }

  close(): void {
    for (const conn of this.connections.values()) this.stop(conn)
    this.connections.clear()
  }

  private settingsOf(row: ManagedServer): Connection['settings'] {
    return {
      host: row.host,
      port: row.port,
      secure: row.secure,
      enabled: row.enabled,
      password: this.deps.encrypter.decrypt(row.password, row.id),
    }
  }

  private start(conn: Connection): void {
    const { host, port, password, secure } = conn.settings
    const rcon = this.deps.createRcon({ host, port, password, secure })
    conn.rcon = rcon
    conn.shutdownSeen = false
    this.setStatus(conn, 'connecting')

    // a client that was stopped or replaced can still emit, so each handler
    // checks it is still the current one
    rcon.on('ready', () => {
      if (conn.rcon === rcon) this.onReady(conn, rcon)
    })
    rcon.on('disconnect', ({ code }) => {
      if (conn.rcon === rcon) this.onDisconnect(conn, code)
    })
    rcon.on('event', (event, timestamp, id) => {
      if (conn.rcon === rcon) this.onEvent(conn, event, timestamp, id)
    })
    // a failed attempt also arrives as a disconnect event
    rcon.connect().catch(() => {})
  }

  private stop(conn: Connection): void {
    const rcon = conn.rcon
    conn.rcon = undefined
    clearInterval(conn.infoTimer)
    rcon?.disconnect()
  }

  private setStatus(
    conn: Connection,
    state: ConnectionStatus['state'],
    lastError: string | null = null
  ): void {
    if (conn.status.state === state && conn.status.lastError === lastError) {
      return
    }
    conn.status = { state, lastError }
    this.emit('status', { serverId: conn.id, status: conn.status })
  }

  private queueGapWrite(conn: Connection, run: () => Promise<unknown>): void {
    conn.gapWrites = conn.gapWrites.then(run).then(
      () => {},
      (err) => {
        this.deps.log.error({ err, serverId: conn.id }, 'could not write gap')
      }
    )
  }

  private onReady(conn: Connection, rcon: Rcon): void {
    const { db, log } = this.deps
    conn.shutdownSeen = false
    this.setStatus(conn, 'online')
    log.info({ serverId: conn.id }, 'rcon connection is ready')

    this.queueGapWrite(conn, () => {
      return db
        .update(connectionGap)
        .set({ endedAt: new Date() })
        .where(
          and(
            eq(connectionGap.serverId, conn.id),
            isNull(connectionGap.endedAt)
          )
        )
    })

    // the timer starts here, not after the send, so a slow send cannot
    // leave two timers running after a quick reconnect
    clearInterval(conn.infoTimer)
    conn.infoTimer = setInterval(() => {
      void this.readServerInfo(conn, rcon)
    }, this.deps.infoIntervalMs)
    rcon.send('watchframes', { enabled: true }).catch((err: unknown) => {
      log.warn({ err, serverId: conn.id }, 'could not start the frame feed')
    })
  }

  private onDisconnect(conn: Connection, code: DisconnectCode): void {
    const wasOnline = conn.status.state === 'online'
    clearInterval(conn.infoTimer)
    this.deps.log.info({ serverId: conn.id, code }, 'rcon connection dropped')

    const authFailed = code === 'AUTH_FAILED'
    this.setStatus(conn, authFailed ? 'auth_failed' : 'retrying', code)

    // a server that never got online has nothing to leave a gap in
    if (!wasOnline) return
    let cause: typeof connectionGap.$inferInsert.cause = 'socket_drop'
    if (authFailed) cause = 'auth_failed'
    else if (conn.shutdownSeen) cause = 'shutdown_event'
    this.queueGapWrite(conn, () => {
      return this.deps.db
        .insert(connectionGap)
        .values({ serverId: conn.id, startedAt: new Date(), cause })
        .onConflictDoNothing()
    })
  }

  private onEvent(
    conn: Connection,
    event: GameEvent,
    timestamp: string,
    id: string
  ): void {
    if (event.name === 'server.shutdown') conn.shutdownSeen = true
    if (event.name === 'server.frames') {
      void this.writeRedis(conn, 'frames', () => {
        return writeFrames(
          this.deps.redis,
          conn.id,
          event as unknown as Events['server.frames']
        )
      })
    }
    this.emit('event', { serverId: conn.id, event, timestamp, id })
  }

  // logs the first failure and the first success after it, not every write
  private async writeRedis(
    conn: Connection,
    what: string,
    write: () => Promise<void>
  ): Promise<void> {
    const { log } = this.deps
    try {
      await write()
    } catch (err) {
      if (!conn.failing.has(what)) {
        log.warn({ err, serverId: conn.id }, `could not write ${what}`)
      }
      conn.failing.add(what)
      return
    }
    if (conn.failing.delete(what)) {
      log.info({ serverId: conn.id }, `writing ${what} works again`)
    }
  }

  private async readServerInfo(conn: Connection, rcon: Rcon): Promise<void> {
    if (conn.infoRunning) return
    conn.infoRunning = true
    try {
      const info = await rcon.send<ServerInfo>('serverinfo')
      await this.writeRedis(conn, 'serverinfo', () => {
        return writeInfo(this.deps.redis, conn.id, info, Date.now())
      })
      await this.storeReported(conn, info)
    } catch (err) {
      this.deps.log.warn({ err, serverId: conn.id }, 'serverinfo failed')
    } finally {
      conn.infoRunning = false
    }
  }

  private async storeReported(
    conn: Connection,
    info: ServerInfo
  ): Promise<void> {
    const { serverName, version, maxPlayers } = info
    const reported = reportedOf(serverName, version, maxPlayers)
    if (reported === conn.reported) return
    await this.deps.db
      .update(server)
      .set({ reportedName: serverName, reportedVersion: version, maxPlayers })
      .where(eq(server.id, conn.id))
    conn.reported = reported
  }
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
