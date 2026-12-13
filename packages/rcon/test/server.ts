import { createHmac, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import type { RawData, WebSocket } from 'ws'
import { WebSocketServer } from 'ws'

interface Reply {
  data?: unknown
  error?: { code: string; message: string }
  raw?: object
}

export interface TestServerOptions {
  password?: string
  answerPings?: boolean
  answerAuth?: boolean
  onCommand?: (cmd: string, data: unknown) => Reply | 'silent'
}

export interface TestServer {
  port: number
  connections: number
  sockets: Set<WebSocket>
  emit: (event: { name: string; [field: string]: unknown }) => void
  dropAll: () => void
  close: () => Promise<void>
}

export const PASSWORD = 'secret'

// fetch's bad ports all sit below this, and the OS hands out low ports when its range starts low
const MIN_PORT = 20_000

const bind = async (port: number): Promise<WebSocketServer | null> => {
  // on Windows a dual-stack listener can share a port another process holds on 127.0.0.1, which then takes the client's connection
  const wss = new WebSocketServer({ host: '127.0.0.1', port })
  try {
    await once(wss, 'listening')
    return wss
  } catch {
    return null
  }
}

const listen = async (): Promise<WebSocketServer> => {
  for (let attempt = 0; attempt < 6; attempt++) {
    const port =
      attempt === 0
        ? 0
        : MIN_PORT + Math.floor(Math.random() * (65_536 - MIN_PORT))
    const wss = await bind(port)
    if (!wss) continue
    if ((wss.address() as AddressInfo).port >= MIN_PORT) return wss
    wss.close()
  }
  throw new Error(`No free port from ${MIN_PORT} after 6 tries`)
}

export const startServer = async (
  options: TestServerOptions = {}
): Promise<TestServer> => {
  const password = options.password ?? PASSWORD
  const wss = await listen()

  const server: TestServer = {
    port: (wss.address() as AddressInfo).port,
    connections: 0,
    sockets: new Set(),
    emit: (event) => {
      const message = JSON.stringify({
        type: 'event',
        id: randomUUID(),
        timestamp: '2026-01-01T00:00:00Z',
        event,
      })
      for (const socket of server.sockets) socket.send(message)
    },
    dropAll: () => {
      for (const socket of server.sockets) socket.terminate()
    },
    close: () => {
      server.dropAll()
      return new Promise((resolve) => {
        return wss.close(() => {
          return resolve()
        })
      })
    },
  }

  wss.on('connection', (socket) => {
    server.connections++
    server.sockets.add(socket)
    socket.on('close', () => {
      return server.sockets.delete(socket)
    })
    const nonce = 'nonce-123'
    const send = (message: object) => {
      return socket.send(JSON.stringify(message))
    }
    send({ type: 'hello', nonce })

    socket.on('message', (raw: RawData) => {
      const message = JSON.parse(raw.toString())
      if (message.type === 'auth') {
        const hash = createHmac('sha256', password).update(nonce).digest('hex')
        if (message.hash !== hash) return socket.close()
        if (options.answerAuth === false) return
        send({ type: 'auth_ok', serverName: 'Test', version: '1.0' })
      } else if (message.type === 'ping') {
        if (options.answerPings !== false) {
          send({ type: 'pong', serverTime: Date.now() })
        }
      } else if (message.type === 'command') {
        const reply = options.onCommand?.(message.cmd, message.data) ?? {
          data: { cmd: message.cmd, args: message.data },
        }
        if (reply === 'silent') return
        if (reply.raw)
          return send({ type: 'result', id: message.id, ...reply.raw })
        send({
          type: 'result',
          id: message.id,
          success: !reply.error,
          ...(reply.error ? { error: reply.error } : { data: reply.data }),
        })
      }
    })
  })

  return server
}
