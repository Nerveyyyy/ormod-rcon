import { randomUUIDv7 } from 'node:crypto'
import { EventEmitter } from 'node:events'
import {
  adminCommands,
  banCommands,
  muteCommands,
  whitelistCommands,
} from './commands/access.js'
import { baseCommands } from './commands/bases.js'
import { playerCommands } from './commands/players.js'
import { serverCommands } from './commands/server.js'
import type { DisconnectCode } from './errors.js'
import { isServerErrorCode, RconError } from './errors.js'
import type { RconEvents } from './events.js'
import { RESERVED_EVENTS } from './events.js'
import type { RconInfo, RconOptions } from './options.js'
import {
  HANDSHAKE_TIMEOUT_MS,
  MAX_BACKOFF_MS,
  MAX_INBOUND_LENGTH,
  MAX_MESSAGE_LENGTH,
  MAX_PENDING_COMMANDS,
  MIN_BACKOFF_MS,
  PING_INTERVAL_MS,
} from './options.js'
import type {
  AuthOk,
  ClientMessage,
  CommandResult,
  EventMessage,
  ServerMessage,
} from './protocol.js'
import { parseMessage, signNonce } from './protocol.js'

const report = (error: unknown): void => {
  process.emitWarning(error instanceof Error ? error : new Error(String(error)))
}

const errorText = (error: unknown): string => {
  return error instanceof Error ? error.message : ''
}

type State = 'idle' | 'connecting' | 'authenticating' | 'ready'

// the server closes the socket without a reason, so the state it closed in says why
const CLOSE_CODES = {
  connecting: 'CONNECT_FAILED',
  authenticating: 'AUTH_FAILED',
  ready: 'DISCONNECTED',
} as const

interface Pending {
  resolve: (data: unknown) => void
  reject: (error: RconError) => void
  timer: NodeJS.Timeout
}

export class Rcon extends EventEmitter<RconEvents> {
  readonly server = serverCommands(this)
  readonly players = playerCommands(this)
  readonly bans = banCommands(this)
  readonly whitelist = whitelistCommands(this)
  readonly mutes = muteCommands(this)
  readonly admins = adminCommands(this)
  readonly bases = baseCommands(this)

  private readonly url: string
  private readonly password: string
  private readonly reconnect: boolean
  private readonly timeoutMs: number
  private readonly handshakeTimeoutMs: number
  private readonly pingIntervalMs: number
  private readonly minBackoffMs: number
  private readonly maxBackoffMs: number
  private readonly maxPendingCommands: number
  private readonly maxMessageLength: number
  private readonly maxInboundLength: number
  private state: State = 'idle'
  private socket: WebSocket | null = null
  private info: RconInfo | null = null
  private attempt: PromiseWithResolvers<RconInfo> | null = null
  private readonly pending = new Map<string, Pending>()
  private backoffMs: number
  // one timer at a time: handshake deadline, next ping, pong deadline or retry
  private timer: NodeJS.Timeout | undefined

  constructor(options: RconOptions) {
    super()
    const scheme = options.secure ? 'wss' : 'ws'
    this.url = `${scheme}://${options.host}:${options.port}`
    this.password = options.password
    this.reconnect = options.reconnect ?? true
    this.timeoutMs = options.timeoutMs ?? 5_000
    this.handshakeTimeoutMs = options.handshakeTimeoutMs ?? HANDSHAKE_TIMEOUT_MS
    this.pingIntervalMs = options.pingIntervalMs ?? PING_INTERVAL_MS
    this.minBackoffMs = options.minBackoffMs ?? MIN_BACKOFF_MS
    this.maxBackoffMs = options.maxBackoffMs ?? MAX_BACKOFF_MS
    this.maxPendingCommands = options.maxPendingCommands ?? MAX_PENDING_COMMANDS
    this.maxMessageLength = options.maxMessageLength ?? MAX_MESSAGE_LENGTH
    this.maxInboundLength = options.maxInboundLength ?? MAX_INBOUND_LENGTH
    this.backoffMs = this.minBackoffMs
  }

  get ready(): boolean {
    return this.state === 'ready'
  }

  connect(): Promise<RconInfo> {
    if (this.state === 'ready' && this.info) {
      return Promise.resolve(this.info)
    }
    if (!this.attempt) {
      this.attempt = Promise.withResolvers<RconInfo>()
      // close() rejects this, and a caller that ignores connect() would crash on it
      this.attempt.promise.catch(() => {})
    }
    const { promise } = this.attempt
    if (this.state === 'idle') this.open()
    return promise
  }

  disconnect(): void {
    this.close('DISCONNECTED', '', false)
  }

  async send<T = unknown>(cmd: string, data?: object): Promise<T> {
    if (this.state !== 'ready') {
      throw new RconError('NOT_CONNECTED', 'Not connected')
    }
    if (this.pending.size >= this.maxPendingCommands) {
      throw new RconError('SERVER_BUSY', 'Too many commands awaiting a reply')
    }
    const id = randomUUIDv7()
    const frame = this.encode(
      { type: 'command', id, cmd, data },
      `Command ${cmd}`
    )
    const result = new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new RconError('TIMEOUT', `Command ${cmd} timed out`))
      }, this.timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
    })
    this.socket?.send(frame)
    // the server answers each command with the shape its caller asked for
    return result as Promise<T>
  }

  sendRaw(message: object): void {
    if (this.state !== 'ready')
      throw new RconError('NOT_CONNECTED', 'Not connected')
    this.socket?.send(this.encode(message, 'Message'))
  }

  private open(): void {
    this.state = 'connecting'
    let socket: WebSocket
    try {
      socket = new WebSocket(this.url)
    } catch (error) {
      // an unparseable host or port throws here instead of firing close
      this.close('CONNECT_FAILED', errorText(error))
      return
    }
    this.socket = socket
    this.schedule(this.handshakeTimeoutMs, () => {
      return this.close('CONNECT_FAILED')
    })
    let reason = ''
    socket.addEventListener('error', (event) => {
      reason = event.message || errorText(event.error)
    })
    socket.addEventListener('message', ({ data }) => {
      if (socket !== this.socket) return
      try {
        this.onMessage(data)
      } catch {
        // a handler bug must not escape and kill the process
      }
    })
    socket.addEventListener('close', () => {
      if (socket !== this.socket || this.state === 'idle') return
      this.close(CLOSE_CODES[this.state], reason)
    })
  }
  private authenticate(
    message: Extract<ServerMessage, { type: 'hello' }>
  ): void {
    if (this.state !== 'connecting') return
    this.state = 'authenticating'
    this.write({ type: 'auth', hash: signNonce(this.password, message.nonce) })
  }

  private onReady(message: AuthOk): void {
    if (this.state !== 'authenticating') return
    const info = { serverName: message.serverName, version: message.version }
    this.state = 'ready'
    this.info = info
    this.backoffMs = this.minBackoffMs
    this.schedule(this.pingIntervalMs, () => {
      return this.ping()
    })
    this.attempt?.resolve(info)
    this.attempt = null
    this.notify('ready', info)
  }

  private ping(): void {
    this.schedule(this.timeoutMs, () => {
      return this.close('TIMEOUT')
    })
    this.write({ type: 'ping' })
  }

  private close(
    code: DisconnectCode,
    reason = '',
    retry = this.reconnect && code !== 'AUTH_FAILED'
  ): void {
    const socket = this.socket
    this.socket = null
    this.state = 'idle'
    clearTimeout(this.timer)
    socket?.close()

    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer)
      pending.reject(new RconError('DISCONNECTED', 'Connection closed'))
    }
    this.pending.clear()

    this.attempt?.reject(
      new RconError(code, `Connection failed: ${reason || code}`)
    )
    this.attempt = null

    if (retry) {
      this.schedule(this.backoffMs * (0.5 + Math.random() / 2), () => {
        this.open()
      })
      this.backoffMs = Math.min(this.backoffMs * 2, this.maxBackoffMs)
    }
    // emitted last so a listener calling connect() or disconnect() sees final state
    if (socket) this.notify('disconnect', { code, reconnecting: retry })
  }

  private schedule(ms: number, run: () => void): void {
    clearTimeout(this.timer)
    this.timer = setTimeout(run, ms)
  }

  private write(message: ClientMessage): void {
    this.socket?.send(JSON.stringify(message))
  }
  private encode(message: object, label: string): string {
    const frame = JSON.stringify(message)
    if (Buffer.byteLength(frame) > this.maxMessageLength) {
      throw new RconError('INVALID_ARGS', `${label} is too long to send`)
    }
    return frame
  }

  private onMessage(raw: unknown): void {
    if (typeof raw === 'string' && raw.length > this.maxInboundLength) {
      report(new Error(`Dropped a message of ${raw.length} characters`))
      return
    }
    const message = parseMessage(raw)
    if (!message) return
    this.notify('message', message)
    switch (message.type) {
      case 'hello':
        this.authenticate(message)
        return
      case 'auth_ok':
        this.onReady(message)
        return
      case 'pong':
        if (this.state === 'ready') {
          this.schedule(this.pingIntervalMs, () => {
            return this.ping()
          })
        }
        return
      case 'result':
        this.onResult(message)
        return
      case 'event':
        this.onEvent(message)
        return
    }
  }

  private onResult(message: CommandResult): void {
    const pending = this.pending.get(message.id)
    if (!pending) return
    this.pending.delete(message.id)
    clearTimeout(pending.timer)
    if (message.success) {
      pending.resolve(message.data)
    } else {
      const { code, message: text } = message.error
      pending.reject(
        isServerErrorCode(code)
          ? new RconError(code, text)
          : new RconError('UNKNOWN_ERROR', `${code}: ${text}`)
      )
    }
  }

  private onEvent(message: EventMessage): void {
    const { event, timestamp, id } = message
    this.notify('event', event, timestamp, id)
    if (RESERVED_EVENTS.has(event.name)) return
    this.notify(event.name, event, timestamp, id)
  }

  // one throwing or rejecting listener must not stop the others or the client
  private notify(name: string, ...args: unknown[]): void {
    for (const listener of this.rawListeners(name as 'ready')) {
      try {
        const result: unknown = (
          listener as (...a: unknown[]) => unknown
        ).apply(this, args)
        if (typeof (result as PromiseLike<unknown>)?.then === 'function') {
          Promise.resolve(result).catch(report)
        }
      } catch (error) {
        report(error)
      }
    }
  }
}
