import { EventEmitter } from 'node:events'
import type { Rcon, RconOptions } from 'ormod-rcon'

type Handler = (data?: object) => unknown

// What the manager uses of Rcon: connect, disconnect, send and the events.
export class StubRcon extends EventEmitter {
  readonly sent: { cmd: string; data?: object }[] = []
  readonly handlers = new Map<string, Handler>()
  disconnected = false

  constructor(readonly options: RconOptions) {
    super()
  }

  async connect(): Promise<{ serverName: string; version: string }> {
    return { serverName: 'stub', version: '0' }
  }

  disconnect(): void {
    this.disconnected = true
    this.emit('disconnect', { code: 'DISCONNECTED', reconnecting: false })
  }

  async send(cmd: string, data?: object): Promise<unknown> {
    this.sent.push({ cmd, data })
    return this.handlers.get(cmd)?.(data)
  }

  becomeReady(): void {
    this.emit('ready', { serverName: 'stub', version: '0' })
  }

  drop(code = 'DISCONNECTED', reconnecting = true): void {
    this.emit('disconnect', { code, reconnecting })
  }

  gameEvent(event: { name: string }, id = 'event-id'): void {
    this.emit('event', event, new Date().toISOString(), id)
  }
}

export const stubFactory = () => {
  const created: StubRcon[] = []
  return {
    created,
    createRcon: (options: RconOptions): Rcon => {
      const stub = new StubRcon(options)
      created.push(stub)
      return stub as unknown as Rcon
    },
    latest: (host: string): StubRcon | undefined => {
      return created.filter((stub) => stub.options.host === host).at(-1)
    },
    all: (host: string): StubRcon[] => {
      return created.filter((stub) => stub.options.host === host)
    },
  }
}
