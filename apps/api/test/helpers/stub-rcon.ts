import type { DisconnectCode, GameEvent, RconOptions } from 'ormod-rcon'
import { Rcon } from 'ormod-rcon'

type Handler = (data?: object) => unknown

// Replaces the socket: connect, disconnect and send. The typed helpers on
// Rcon build on send, so they run against the handlers below.
export class StubRcon extends Rcon {
  readonly sent: { cmd: string; data?: object }[] = []
  readonly handlers = new Map<string, Handler>()
  disconnected = false

  constructor(readonly options: RconOptions) {
    super(options)
  }

  override async connect(): Promise<{ serverName: string; version: string }> {
    return { serverName: 'stub', version: '0' }
  }

  override disconnect(): void {
    this.disconnected = true
    this.emit('disconnect', { code: 'DISCONNECTED', reconnecting: false })
  }

  override async send<T = unknown>(cmd: string, data?: object): Promise<T> {
    this.sent.push({ cmd, data })
    return this.handlers.get(cmd)?.(data) as T
  }

  becomeReady(): void {
    this.emit('ready', { serverName: 'stub', version: '0' })
  }

  drop(code: DisconnectCode = 'DISCONNECTED', reconnecting = true): void {
    this.emit('disconnect', { code, reconnecting })
  }

  gameEvent(event: GameEvent, id = 'event-id'): void {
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
      return stub
    },
    latest: (host: string): StubRcon | undefined => {
      return created
        .filter((stub) => {
          return stub.options.host === host
        })
        .at(-1)
    },
    all: (host: string): StubRcon[] => {
      return created.filter((stub) => {
        return stub.options.host === host
      })
    },
  }
}
