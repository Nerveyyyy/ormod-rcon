import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RconInfo } from '../src/index.js'
import { Rcon, RconError } from '../src/index.js'
import type { TestServer } from './server.js'
import { PASSWORD, startServer } from './server.js'

const once = <T>(rcon: Rcon, name: string) => {
  return new Promise<T>((resolve) => {
    rcon.once(name as 'ready', resolve as () => void)
  })
}

const sleep = (ms: number) => {
  return new Promise((resolve) => {
    return setTimeout(resolve, ms)
  })
}

// long enough for a loopback connect that needs a SYN retry on Windows
const TIMEOUT_MS = 2_000

// a test that waits out a timeout fakes timers before connecting, so the real handshake has no deadline
const fakeTimers = () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
}

// a loopback connect on Windows is sometimes refused for a moment; the client retries with backoff, so wait for its ready
const connect = async (rcon: Rcon): Promise<RconInfo> => {
  const ready = once<RconInfo>(rcon, 'ready')
  for (let attempt = 1; ; attempt++) {
    try {
      return await rcon.connect()
    } catch (error) {
      const code = (error as RconError).code
      if (attempt === 3 || code !== 'CONNECT_FAILED') throw error
      // fake timers hold the client's own retry, and connect() dials again at once
      if (!vi.isFakeTimers()) return ready
    }
  }
}

let server: TestServer | undefined
let clients: Rcon[] = []

afterEach(async () => {
  vi.useRealTimers()
  for (const client of clients) client.disconnect()
  clients = []
  await server?.close()
  server = undefined
})

const setup = async (
  serverOptions: Parameters<typeof startServer>[0] = {},
  clientOptions: Partial<ConstructorParameters<typeof Rcon>[0]> = {}
) => {
  server = await startServer(serverOptions)
  const rcon = new Rcon({
    host: '127.0.0.1',
    port: server.port,
    password: PASSWORD,
    timeoutMs: TIMEOUT_MS,
    ...clientOptions,
  })
  clients.push(rcon)
  return { rcon, server }
}

describe('connect', () => {
  it('resolves with server info and emits ready', async () => {
    const { rcon } = await setup()
    const ready = once(rcon, 'ready')
    expect(await connect(rcon)).toEqual({ serverName: 'Test', version: '1.0' })
    expect(await ready).toEqual({ serverName: 'Test', version: '1.0' })
    expect(rcon.ready).toBe(true)
  })

  it('rejects AUTH_FAILED on a wrong password and stops retrying', async () => {
    const { rcon, server } = await setup({}, { password: 'wrong' })
    await expect(rcon.connect()).rejects.toMatchObject({ code: 'AUTH_FAILED' })
    await sleep(1300)
    expect(server.connections).toBe(1)
  })

  it('stays pending while reconnecting and resolves on the next ready', async () => {
    const { rcon, server } = await setup()
    await connect(rcon)
    const disconnect = once(rcon, 'disconnect')
    server.dropAll()
    expect(await disconnect).toEqual({
      code: 'DISCONNECTED',
      reconnecting: true,
    })
    expect(rcon.ready).toBe(false)
    expect(await rcon.connect()).toEqual({ serverName: 'Test', version: '1.0' })
    expect(rcon.ready).toBe(true)
  })

  it('rejects a pending connect() when disconnect() is called', async () => {
    const { rcon } = await setup()
    const pending = rcon.connect()
    rcon.disconnect()
    await expect(pending).rejects.toMatchObject({ code: 'DISCONNECTED' })
  })

  it('does not reconnect after disconnect()', async () => {
    const { rcon, server } = await setup()
    await connect(rcon)
    rcon.disconnect()
    await sleep(1300)
    expect(server.connections).toBe(1)
  })

  it('rejects CONNECT_FAILED for an unparseable host when reconnect is off', async () => {
    const { rcon } = await setup({}, { host: 'bad host', reconnect: false })
    await expect(rcon.connect()).rejects.toMatchObject({
      code: 'CONNECT_FAILED',
    })
  })

  it('rejects CONNECT_FAILED on a port the WebSocket refuses when reconnect is off', async () => {
    const { rcon } = await setup({}, { port: 6666, reconnect: false })
    await expect(rcon.connect()).rejects.toMatchObject({
      code: 'CONNECT_FAILED',
    })
  })

  it('rejects CONNECT_FAILED after handshakeTimeoutMs and keeps reconnecting', async () => {
    const { rcon } = await setup(
      { answerAuth: false },
      { handshakeTimeoutMs: 200, timeoutMs: 30_000 }
    )
    const disconnect = once(rcon, 'disconnect')
    const start = Date.now()
    await expect(rcon.connect()).rejects.toMatchObject({
      code: 'CONNECT_FAILED',
    })
    expect(Date.now() - start).toBeLessThan(2_000)
    expect(await disconnect).toEqual({
      code: 'CONNECT_FAILED',
      reconnecting: true,
    })
  })

  it('returns the same promise while a connect is in flight', async () => {
    const { rcon } = await setup()
    const first = rcon.connect()
    expect(rcon.connect()).toBe(first)
    await first
  })
})

describe('commands', () => {
  it('rejects NOT_CONNECTED before connect', async () => {
    const { rcon } = await setup()
    await expect(rcon.send('getplayers')).rejects.toMatchObject({
      code: 'NOT_CONNECTED',
    })
  })

  it('routes 100 concurrent results to their own callers', async () => {
    const { rcon } = await setup({
      onCommand: (_cmd, data) => {
        return { data }
      },
    })
    await connect(rcon)
    const results = await Promise.all(
      Array.from({ length: 100 }, (_, n) => {
        return rcon.send('echo', { n })
      })
    )
    expect(results).toEqual(
      Array.from({ length: 100 }, (_, n) => {
        return { n }
      })
    )
  })

  it('maps helpers to commands', async () => {
    const { rcon } = await setup()
    await connect(rcon)
    expect(await rcon.players.kick('1', 'AFK')).toEqual({
      cmd: 'kick',
      args: { steamId: '1', reason: 'AFK' },
    })
    expect(await rcon.mutes.list()).toEqual({ cmd: 'getmutes' })
    expect(await rcon.mutes.add('1')).toEqual({
      cmd: 'mute',
      args: { steamId: '1' },
    })
    expect(await rcon.bases.list()).toEqual({ cmd: 'getbases' })
  })

  it('rejects with RconError carrying the server code', async () => {
    const { rcon } = await setup({
      onCommand: () => {
        return {
          error: { code: 'PLAYER_NOT_ONLINE', message: 'nope' },
        }
      },
    })
    await connect(rcon)
    const error = await rcon.send('kick').catch((e) => {
      return e
    })
    expect(error).toBeInstanceOf(RconError)
    expect(error).toMatchObject({ code: 'PLAYER_NOT_ONLINE', message: 'nope' })
  })

  it('rejects TIMEOUT when the server never answers', async () => {
    const { rcon } = await setup({
      onCommand: () => {
        return 'silent'
      },
    })
    fakeTimers()
    await connect(rcon)
    const result = expect(rcon.send('slow')).rejects.toMatchObject({
      code: 'TIMEOUT',
    })
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS)
    await result
  })

  it('rejects pending commands with DISCONNECTED when the server drops', async () => {
    const { rcon, server } = await setup({
      onCommand: () => {
        return 'silent'
      },
    })
    await connect(rcon)
    const pending = rcon.send('slow')
    await sleep(20)
    const ready = once(rcon, 'ready')
    server.dropAll()
    await expect(pending).rejects.toMatchObject({ code: 'DISCONNECTED' })
    await ready
  })
})

describe('events', () => {
  it('passes (event, timestamp, id) to typed and event listeners', async () => {
    const { rcon, server } = await setup()
    await connect(rcon)
    const typed: unknown[] = []
    const generic: unknown[] = []
    rcon.on('player.join', (...a) => {
      return typed.push(...a)
    })
    rcon.on('event', (...a) => {
      return generic.push(...a)
    })
    server.emit({ name: 'player.join', steamId: '1', displayName: 'A', ip: '' })
    await vi.waitFor(() => {
      return expect(generic).toHaveLength(3)
    })
    const event = {
      name: 'player.join',
      steamId: '1',
      displayName: 'A',
      ip: '',
    }
    expect(typed).toEqual([
      event,
      '2026-01-01T00:00:00Z',
      expect.stringMatching(/^[0-9a-f-]{36}$/),
    ])
    expect(generic).toEqual(typed)
  })

  it('keeps reserved names off lifecycle listeners but sends them as event', async () => {
    const { rcon, server } = await setup()
    await connect(rcon)
    const lifecycle = vi.fn()
    rcon.on('error' as 'ready', lifecycle)
    rcon.on('ready', lifecycle)
    rcon.on('disconnect', lifecycle)
    const names: string[] = []
    rcon.on('event', (event) => {
      return names.push(event.name)
    })
    for (const name of ['error', 'ready', 'disconnect']) {
      server.emit({ name })
    }
    await sleep(50)
    expect(names).toEqual(['error', 'ready', 'disconnect'])
    expect(lifecycle).not.toHaveBeenCalled()
  })
})

describe('messages', () => {
  it('emits every parsed server message on message', async () => {
    const { rcon, server } = await setup()
    const types: string[] = []
    rcon.on('message', (message) => {
      return types.push(message.type)
    })
    await connect(rcon)
    await rcon.send('getplayers')
    server.emit({ name: 'server.save' })
    await sleep(50)
    expect(types).toEqual(
      expect.arrayContaining(['hello', 'auth_ok', 'result', 'event'])
    )
  })
})

describe('malformed server messages', () => {
  // the event follows the bad reply on the same socket, so once it arrives the reply was handled and the command must still be pending
  const sendDropped = async (raw: object) => {
    let answered = 0
    const { rcon, server } = await setup({
      onCommand: () => {
        answered++
        return { raw }
      },
    })
    await connect(rcon)
    const pending = rcon.send('kick')
    await vi.waitFor(() => {
      return expect(answered).toBe(1)
    })
    const event = once(rcon, 'event')
    server.emit({ name: 'server.save' })
    await event
    expect(rcon.ready).toBe(true)
    rcon.disconnect()
    await expect(pending).rejects.toMatchObject({ code: 'DISCONNECTED' })
  }

  it('keeps waiting when a failed result has no error', async () => {
    await sendDropped({ success: false })
  })

  it('drops a result whose error is not an object', async () => {
    await sendDropped({ success: false, error: 'boom' })
  })

  it('drops events without a name and keeps handling later ones', async () => {
    const { rcon, server } = await setup()
    await connect(rcon)
    const names: string[] = []
    rcon.on('event', (event) => {
      return names.push(event.name)
    })
    for (const socket of server.sockets) {
      socket.send(
        JSON.stringify({ type: 'event', id: 'a', timestamp: 't', event: null })
      )
      socket.send(JSON.stringify({ type: 'event', id: 'a', timestamp: 't' }))
    }
    server.emit({ name: 'server.save' })
    await sleep(50)
    expect(names).toEqual(['server.save'])
    expect(rcon.ready).toBe(true)
  })

  it('drops events without a string id and keeps handling later ones', async () => {
    const { rcon, server } = await setup()
    await connect(rcon)
    const names: string[] = []
    rcon.on('event', (event) => {
      return names.push(event.name)
    })
    const event = { name: 'bad' }
    for (const socket of server.sockets) {
      socket.send(JSON.stringify({ type: 'event', timestamp: 't', event }))
      socket.send(
        JSON.stringify({ type: 'event', id: 5, timestamp: 't', event })
      )
    }
    server.emit({ name: 'server.save' })
    await vi.waitFor(() => {
      return expect(names).toEqual(['server.save'])
    })
    expect(rcon.ready).toBe(true)
  })
})

describe('maxMessageLength', () => {
  it('rejects INVALID_ARGS before sending when the frame is over the limit', async () => {
    const received: string[] = []
    const { rcon } = await setup(
      {
        onCommand: (cmd) => {
          received.push(cmd)
          return { data: {} }
        },
      },
      { maxMessageLength: 100 }
    )
    await connect(rcon)
    // 60 characters of 2 bytes each fit by character count but not by byte count
    await expect(
      rcon.send('echo', { text: 'é'.repeat(60) })
    ).rejects.toMatchObject({
      code: 'INVALID_ARGS',
    })
    await rcon.send('short')
    expect(received).toEqual(['short'])
  })
})

describe('sendRaw length', () => {
  it('throws INVALID_ARGS for a message over the limit', async () => {
    const { rcon } = await setup({}, { maxMessageLength: 100 })
    await connect(rcon)
    expect(() => {
      return rcon.sendRaw({ pad: 'x'.repeat(200) })
    }).toThrow(expect.objectContaining({ code: 'INVALID_ARGS' }))
  })
})

describe('inbound safety', () => {
  it('drops an oversized message and keeps the connection', async () => {
    const warn = vi.spyOn(process, 'emitWarning').mockImplementation(() => {})
    try {
      const { rcon, server } = await setup({}, { maxInboundLength: 500 })
      await connect(rcon)
      const names: string[] = []
      rcon.on('event', (event) => {
        return names.push(event.name)
      })
      server.emit({ name: 'big', pad: 'x'.repeat(1_000) })
      server.emit({ name: 'server.save' })
      await vi.waitFor(() => {
        return expect(names).toEqual(['server.save'])
      })
      expect(warn).toHaveBeenCalled()
      expect(rcon.ready).toBe(true)
    } finally {
      warn.mockRestore()
    }
  })

  it('maps an unknown error code to UNKNOWN_ERROR', async () => {
    const { rcon } = await setup({
      onCommand: () => {
        return { error: { code: 'FUTURE_CODE', message: 'nope' } }
      },
    })
    await connect(rcon)
    await expect(rcon.send('kick')).rejects.toMatchObject({
      code: 'UNKNOWN_ERROR',
      message: 'FUTURE_CODE: nope',
    })
  })

  it('ignores a result without an id', async () => {
    const { rcon, server } = await setup()
    await connect(rcon)
    const names: string[] = []
    rcon.on('event', (event) => {
      return names.push(event.name)
    })
    for (const socket of server.sockets) {
      socket.send(JSON.stringify({ type: 'result', success: true, data: {} }))
    }
    server.emit({ name: 'server.save' })
    await vi.waitFor(() => {
      return expect(names).toEqual(['server.save'])
    })
    expect(rcon.ready).toBe(true)
  })

  it('passes unknown event names and fields through and ignores unknown message types', async () => {
    const { rcon, server } = await setup()
    await connect(rcon)
    const events: unknown[] = []
    rcon.on('event', (event) => {
      return events.push(event)
    })
    for (const socket of server.sockets) {
      socket.send(JSON.stringify({ type: 'future', value: 1 }))
    }
    server.emit({ name: 'player.future', extra: { deep: [1] } })
    await vi.waitFor(() => {
      return expect(events).toHaveLength(1)
    })
    expect(events[0]).toEqual({ name: 'player.future', extra: { deep: [1] } })
    expect(rcon.ready).toBe(true)
  })
})

describe('maxPendingCommands', () => {
  it('rejects SERVER_BUSY past the cap without contacting the server', async () => {
    const received: string[] = []
    const { rcon } = await setup(
      {
        onCommand: (cmd) => {
          received.push(cmd)
          return 'silent'
        },
      },
      { maxPendingCommands: 2 }
    )
    fakeTimers()
    await connect(rcon)
    const first = expect(rcon.send('a')).rejects.toMatchObject({
      code: 'TIMEOUT',
    })
    const second = expect(rcon.send('b')).rejects.toMatchObject({
      code: 'TIMEOUT',
    })
    await expect(rcon.send('c')).rejects.toMatchObject({
      code: 'SERVER_BUSY',
    })
    await vi.waitFor(() => {
      return expect(received).toEqual(['a', 'b'])
    })
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS)
    await first
    await second
    const again = expect(rcon.send('d')).rejects.toMatchObject({
      code: 'TIMEOUT',
    })
    await vi.waitFor(() => {
      return expect(received).toEqual(['a', 'b', 'd'])
    })
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS)
    await again
  })
})

describe('options', () => {
  it('uses pingIntervalMs for keepalive', async () => {
    const { rcon } = await setup({ answerPings: false }, { pingIntervalMs: 50 })
    fakeTimers()
    await connect(rcon)
    const disconnect = once(rcon, 'disconnect')
    await vi.advanceTimersByTimeAsync(50)
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS)
    expect(await disconnect).toMatchObject({ code: 'TIMEOUT' })
  })

  it('uses minBackoffMs for the first retry', async () => {
    const { rcon, server } = await setup({}, { minBackoffMs: 20 })
    await connect(rcon)
    const ready = once(rcon, 'ready')
    server.dropAll()
    await vi.waitFor(
      () => {
        return expect(server.connections).toBe(2)
      },
      {
        timeout: 500,
      }
    )
    await ready
  })
})

describe('listener isolation', () => {
  const guard = () => {
    const uncaught = vi.fn()
    const unhandled = vi.fn()
    const warn = vi.spyOn(process, 'emitWarning').mockImplementation(() => {})
    process.on('uncaughtException', uncaught)
    process.on('unhandledRejection', unhandled)
    return {
      uncaught,
      unhandled,
      warn,
      done: () => {
        process.off('uncaughtException', uncaught)
        process.off('unhandledRejection', unhandled)
        warn.mockRestore()
      },
    }
  }

  it('connects when a message listener throws', async () => {
    const g = guard()
    try {
      const { rcon } = await setup()
      rcon.on('message', () => {
        throw new Error('boom')
      })
      await expect(connect(rcon)).resolves.toMatchObject({
        serverName: 'Test',
      })
      expect(g.warn).toHaveBeenCalled()
      expect(g.uncaught).not.toHaveBeenCalled()
    } finally {
      g.done()
    }
  })

  it('runs the other listeners when a typed listener throws', async () => {
    const g = guard()
    try {
      const { rcon, server } = await setup()
      await connect(rcon)
      const seen: string[] = []
      rcon.on('server.save', () => {
        throw new Error('boom')
      })
      rcon.on('server.save', () => {
        return seen.push('typed')
      })
      rcon.on('event', () => {
        return seen.push('event')
      })
      server.emit({ name: 'server.save' })
      await vi.waitFor(() => {
        return expect(seen).toEqual(['event', 'typed'])
      })
      expect(g.warn).toHaveBeenCalled()
      expect(g.uncaught).not.toHaveBeenCalled()
    } finally {
      g.done()
    }
  })

  it('reconnects when a disconnect listener throws', async () => {
    const g = guard()
    try {
      const { rcon, server } = await setup({}, { minBackoffMs: 20 })
      await connect(rcon)
      rcon.on('disconnect', () => {
        throw new Error('boom')
      })
      const ready = once(rcon, 'ready')
      server.dropAll()
      await ready
      expect(g.warn).toHaveBeenCalled()
      expect(g.uncaught).not.toHaveBeenCalled()
      rcon.removeAllListeners('disconnect')
    } finally {
      g.done()
    }
  })

  it('reports a rejecting async listener without an unhandledRejection', async () => {
    const g = guard()
    try {
      const { rcon, server } = await setup()
      await connect(rcon)
      rcon.on('server.save', async () => {
        throw new Error('boom')
      })
      server.emit({ name: 'server.save' })
      await vi.waitFor(() => {
        return expect(g.warn).toHaveBeenCalled()
      })
      await sleep(20)
      expect(g.unhandled).not.toHaveBeenCalled()
    } finally {
      g.done()
    }
  })

  it('does not raise an unhandledRejection when connect() is ignored', async () => {
    const g = guard()
    try {
      const { rcon } = await setup({}, { password: 'wrong', reconnect: false })
      const disconnect = once(rcon, 'disconnect')
      void rcon.connect()
      await disconnect
      await sleep(0)
      expect(g.unhandled).not.toHaveBeenCalled()
    } finally {
      g.done()
    }
  })
})

describe('sendRaw', () => {
  it('writes the object as given and throws when not connected', async () => {
    const { rcon, server } = await setup()
    expect(() => {
      return rcon.sendRaw({ type: 'x' })
    }).toThrow(expect.objectContaining({ code: 'NOT_CONNECTED' }))
    await connect(rcon)
    const [socket] = server.sockets
    const received = new Promise<string>((resolve) => {
      socket?.once('message', (raw) => {
        return resolve(raw.toString())
      })
    })
    rcon.sendRaw({ type: 'something', value: 1 })
    expect(await received).toBe('{"type":"something","value":1}')
  })
})

describe('keepalive', () => {
  it('disconnects with TIMEOUT when a ping gets no pong', async () => {
    const { rcon } = await setup({ answerPings: false })
    fakeTimers()
    await connect(rcon)
    const disconnect = once(rcon, 'disconnect')
    await vi.advanceTimersByTimeAsync(30_000)
    await vi.advanceTimersByTimeAsync(TIMEOUT_MS)
    expect(await disconnect).toMatchObject({ code: 'TIMEOUT' })
  })
})
