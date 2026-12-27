import { EventEmitter } from 'node:events'
import type { DbClient, SecretEncrypter } from '@ormod/database'
import {
  and,
  connectionGap,
  eq,
  isNull,
  organizationSettings,
  server,
} from '@ormod/database'
import type { Redis } from '@ormod/redis'
import type { FastifyBaseLogger } from 'fastify'
import type {
  DisconnectCode,
  Events,
  GameEvent,
  PlayerEntry,
  Rcon,
  RconOptions,
  ServerInfo,
} from 'ormod-rcon'
import { ServerNotFound, ServerOffline } from '#lib/errors.js'
import type { ConnectionStatus } from '#lib/schemas.js'
import type { Retention } from './timeseries.js'
import {
  deleteSeries,
  ensureSeries,
  writeFrames,
  writeInfo,
} from './timeseries.js'

export type ManagedServer = typeof server.$inferSelect

export interface RconContext {
  serverId: string
  organizationId: string
  rcon: Rcon
}

export interface RconHandlers {
  onEvent: (
    ctx: RconContext,
    event: GameEvent,
    timestamp: string,
    id: string
  ) => Promise<void> | void
  onReady: (ctx: RconContext) => Promise<void> | void
  onInfo: (ctx: RconContext, info: ServerInfo) => Promise<void> | void
  onPlayers: (ctx: RconContext, players: PlayerEntry[]) => Promise<void> | void
}

export const noHandlers: RconHandlers = {
  onEvent: () => {},
  onReady: () => {},
  onInfo: () => {},
  onPlayers: () => {},
}

interface ManagerEvents {
  status: [
    { serverId: string; organizationId: string; status: ConnectionStatus },
  ]
}

interface Connection {
  id: string
  organizationId: string
  settings: RconOptions & { enabled: boolean }
  status: ConnectionStatus
  rcon?: Rcon
  infoTimer?: NodeJS.Timeout
  infoRunning: boolean
  playersTimer?: NodeJS.Timeout
  playersRunning: boolean
  // the last serverinfo read, gone when the connection drops
  info?: ServerInfo
  // players getplayers lists as still loading, with when each first showed up
  joining: Map<string, Date>
  shutdownSeen: boolean
  // name, version and max players as last stored, so serverinfo only writes changes
  reported: string
  // redis writes that are failing right now, so each outage logs once
  failing: Set<string>
  // handler calls and gap writes for one server run in arrival order
  writes: Promise<void>
}

export interface ManagerDeps {
  db: DbClient
  redis: Redis
  encrypter: SecretEncrypter
  log: FastifyBaseLogger
  createRcon: (options: RconOptions) => Rcon
  infoIntervalMs: number
  playersIntervalMs: number
  retention: Retention
  handlers: RconHandlers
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

  constructor(private readonly deps: ManagerDeps) {
    super()
  }

  async boot(): Promise<void> {
    const { db, log } = this.deps
    // disabled ones too, so enabling one later finds its metric series
    const rows = await db.select().from(server)
    for (const row of rows) {
      try {
        await this.create(row)
      } catch (err) {
        log.error({ err, serverId: row.id }, 'could not start rcon connection')
      }
    }
  }

  async create(row: ManagedServer): Promise<void> {
    const { redis, retention, log } = this.deps
    try {
      await ensureSeries(redis, row.id, retention)
    } catch (err) {
      // boot retries it, and the row is already saved
      log.error({ err, serverId: row.id }, 'could not prepare metric series')
    }
    this.add(row)
  }

  async delete(serverId: string): Promise<void> {
    const { redis, retention, log } = this.deps
    this.remove(serverId)
    try {
      await deleteSeries(redis, serverId, retention)
    } catch (err) {
      log.error({ err, serverId }, 'could not delete metric series')
    }
  }

  add(row: ManagedServer): void {
    this.remove(row.id)
    const conn: Connection = {
      id: row.id,
      organizationId: row.organizationId,
      settings: this.settingsOf(row),
      status: { state: 'disabled', lastError: null },
      infoRunning: false,
      playersRunning: false,
      joining: new Map(),
      shutdownSeen: false,
      reported: reportedOf(
        row.reportedName,
        row.reportedVersion,
        row.maxPlayers
      ),
      failing: new Set(),
      writes: Promise.resolve(),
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

  client(serverId: string, organizationId: string): Rcon {
    const conn = this.connections.get(serverId)
    if (!conn || conn.organizationId !== organizationId) {
      throw new ServerNotFound()
    }
    if (conn.status.state !== 'online' || !conn.rcon) throw new ServerOffline()
    return conn.rcon
  }

  online(organizationId: string): { serverId: string; rcon: Rcon }[] {
    const servers: { serverId: string; rcon: Rcon }[] = []
    for (const conn of this.connections.values()) {
      if (
        conn.organizationId === organizationId &&
        conn.status.state === 'online' &&
        conn.rcon
      ) {
        servers.push({ serverId: conn.id, rcon: conn.rcon })
      }
    }
    return servers
  }

  status(serverId: string): ConnectionStatus {
    const conn = this.connections.get(serverId)
    return conn?.status ?? { state: 'disabled', lastError: null }
  }

  lastInfo(serverId: string): ServerInfo | undefined {
    return this.connections.get(serverId)?.info
  }

  joining(serverId: string): { steamId: string; since: Date }[] {
    const joining = this.connections.get(serverId)?.joining
    return [...(joining ?? [])].map(([steamId, since]) => {
      return { steamId, since }
    })
  }

  statuses(): Map<string, ConnectionStatus> {
    return new Map(
      [...this.connections].map(([id, conn]) => {
        return [id, conn.status]
      })
    )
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
    rcon.on('server.frames', (frames) => {
      if (conn.rcon === rcon) this.onFrames(conn, frames)
    })
    rcon.on('event', (event, timestamp, id) => {
      if (conn.rcon === rcon) this.onEvent(conn, rcon, event, timestamp, id)
    })
    // a failed attempt also arrives as a disconnect event
    rcon.connect().catch(() => {})
  }

  private stop(conn: Connection): void {
    const rcon = conn.rcon
    conn.rcon = undefined
    conn.info = undefined
    conn.joining.clear()
    clearInterval(conn.infoTimer)
    clearInterval(conn.playersTimer)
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
    this.emit('status', {
      serverId: conn.id,
      organizationId: conn.organizationId,
      status: conn.status,
    })
  }

  private contextOf(conn: Connection, rcon: Rcon): RconContext {
    return { serverId: conn.id, organizationId: conn.organizationId, rcon }
  }

  // a failure is logged and the chain carries on with the next write
  private queueWrite(conn: Connection, what: string, run: () => unknown): void {
    const { log } = this.deps
    conn.writes = conn.writes.then(run).then(
      () => {},
      (err) => {
        log.error(
          { err, serverId: conn.id, what },
          'could not process rcon write'
        )
      }
    )
  }

  private onReady(conn: Connection, rcon: Rcon): void {
    const { db, log, handlers } = this.deps
    conn.shutdownSeen = false
    this.setStatus(conn, 'online')
    log.info({ serverId: conn.id }, 'rcon connection is ready')

    this.queueWrite(conn, 'close gap', () => {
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
    this.queueWrite(conn, 'ready', () => {
      return handlers.onReady(this.contextOf(conn, rcon))
    })

    // the timer starts here, not after the send, so a slow send cannot
    // leave two timers running after a quick reconnect
    clearInterval(conn.infoTimer)
    conn.infoTimer = setInterval(() => {
      void this.readServerInfo(conn, rcon)
    }, this.deps.infoIntervalMs)
    void this.startPlayersTimer(conn, rcon)
    rcon.server.watchFrames(true).catch((err: unknown) => {
      log.warn({ err, serverId: conn.id }, 'could not start the frame feed')
    })
  }

  private onDisconnect(conn: Connection, code: DisconnectCode): void {
    const { db, log } = this.deps
    const wasOnline = conn.status.state === 'online'
    conn.info = undefined
    conn.joining.clear()
    clearInterval(conn.infoTimer)
    clearInterval(conn.playersTimer)
    log.info({ serverId: conn.id, code }, 'rcon connection dropped')

    const authFailed = code === 'AUTH_FAILED'
    this.setStatus(conn, authFailed ? 'auth_failed' : 'retrying', code)

    // a server that never got online has nothing to leave a gap in
    if (!wasOnline) return
    let cause: typeof connectionGap.$inferInsert.cause = 'socket_drop'
    if (authFailed) cause = 'auth_failed'
    else if (conn.shutdownSeen) cause = 'shutdown_event'
    this.queueWrite(conn, 'open gap', () => {
      return db
        .insert(connectionGap)
        .values({ serverId: conn.id, startedAt: new Date(), cause })
        .onConflictDoNothing()
    })
  }

  private onEvent(
    conn: Connection,
    rcon: Rcon,
    event: GameEvent,
    timestamp: string,
    id: string
  ): void {
    // server.frames has its own listener
    if (event.name === 'server.frames') return
    if (event.name === 'server.shutdown') conn.shutdownSeen = true
    this.queueWrite(conn, event.name, () => {
      return this.deps.handlers.onEvent(
        this.contextOf(conn, rcon),
        event,
        timestamp,
        id
      )
    })
  }

  private onFrames(conn: Connection, frames: Events['server.frames']): void {
    void this.writeRedis(conn, 'frames', () => {
      return writeFrames(this.deps.redis, conn.id, frames)
    })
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
        log.warn({ err, serverId: conn.id, what }, 'could not write to redis')
      }
      conn.failing.add(what)
      return
    }
    if (conn.failing.delete(what)) {
      log.info({ serverId: conn.id, what }, 'redis writes work again')
    }
  }

  private async readServerInfo(conn: Connection, rcon: Rcon): Promise<void> {
    if (conn.infoRunning) return
    const { log } = this.deps
    conn.infoRunning = true
    try {
      const info = await rcon.server.info()
      conn.info = info
      await this.writeRedis(conn, 'serverinfo', () => {
        return writeInfo(this.deps.redis, conn.id, info, Date.now())
      })
      this.queueWrite(conn, 'info', () => {
        return this.deps.handlers.onInfo(this.contextOf(conn, rcon), info)
      })
      await this.storeReported(conn, info)
    } catch (err) {
      log.warn({ err, serverId: conn.id }, 'serverinfo failed')
    } finally {
      conn.infoRunning = false
    }
  }

  async reloadPlayersInterval(organizationId: string): Promise<void> {
    await Promise.all(
      [...this.connections.values()].map((conn) => {
        const { rcon } = conn
        if (
          conn.organizationId !== organizationId ||
          conn.status.state !== 'online' ||
          !rcon
        ) {
          return undefined
        }
        return this.startPlayersTimer(conn, rcon)
      })
    )
  }

  private async startPlayersTimer(conn: Connection, rcon: Rcon): Promise<void> {
    const { db, log, playersIntervalMs } = this.deps
    let ms = playersIntervalMs
    try {
      const [row] = await db
        .select({ seconds: organizationSettings.positionIntervalSeconds })
        .from(organizationSettings)
        .where(eq(organizationSettings.organizationId, conn.organizationId))
      if (row) ms = row.seconds * 1000
    } catch (err) {
      log.warn(
        { err, serverId: conn.id },
        'could not read the position interval'
      )
    }
    if (conn.rcon !== rcon || conn.status.state !== 'online') return
    clearInterval(conn.playersTimer)
    conn.playersTimer = undefined
    if (ms === 0) return
    conn.playersTimer = setInterval(() => {
      void this.readPlayers(conn, rcon)
    }, ms)
  }

  private async readPlayers(conn: Connection, rcon: Rcon): Promise<void> {
    if (conn.playersRunning) return
    const { log } = this.deps
    conn.playersRunning = true
    try {
      const { players } = await rcon.players.list()
      if (conn.rcon !== rcon || conn.status.state !== 'online') return
      const now = new Date()
      conn.joining = new Map(
        players
          .filter((entry) => {
            return !entry.ready && entry.steamId !== '' && entry.steamId !== '0'
          })
          .map((entry) => {
            return [entry.steamId, conn.joining.get(entry.steamId) ?? now]
          })
      )
      this.queueWrite(conn, 'players', () => {
        return this.deps.handlers.onPlayers(this.contextOf(conn, rcon), players)
      })
    } catch (err) {
      log.warn({ err, serverId: conn.id }, 'getplayers failed')
    } finally {
      conn.playersRunning = false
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
