import type { Server, Socket } from 'node:net'
import { connect, createServer } from 'node:net'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Containers } from '../helpers/integration.js'
import {
  bootApp,
  createAccount,
  setAppEnv,
  signIn,
  startContainers,
} from '../helpers/integration.js'

const OWNER_PASSWORD = 'owner-test-password'
// a silent redis costs up to three 1s command timeouts per request
const MAX_MS = 4_000

type Mode = 'forward' | 'refuse' | 'blackhole'

// A stopped container can leave its port open and silent, so the outage is
// simulated with a proxy that either refuses connections or accepts them and
// never answers.
describe('redis outage', () => {
  let containers: Containers
  let proxy: Server | undefined
  let port = 0
  let target: URL
  const sockets = new Set<Socket>()
  let app: FastifyInstance
  let cookie: string

  let mode: Mode = 'forward'
  // chunks the proxy swallows while blackholed, delivered once it forwards again
  let held: Array<() => void> = []

  const relay = (from: Socket, to: Socket): void => {
    from.on('data', (chunk) => {
      if (mode === 'blackhole')
        held.push(() => {
          return to.write(chunk)
        })
      else to.write(chunk)
    })
    from.on('end', () => {
      return to.end()
    })
  }

  const listen = async (): Promise<void> => {
    const server = createServer((client) => {
      const upstream = connect(Number(target.port), target.hostname)
      for (const s of [client, upstream]) {
        sockets.add(s)
        s.on('close', () => {
          return sockets.delete(s)
        })
        s.on('error', () => {
          return s.destroy()
        })
      }
      relay(client, upstream)
      relay(upstream, client)
    })
    await new Promise<void>((resolve) => {
      server.listen(port, '127.0.0.1', resolve)
    })
    port = (server.address() as { port: number }).port
    proxy = server
  }

  const setMode = async (next: Mode): Promise<void> => {
    mode = next
    if (next === 'refuse') {
      proxy?.close()
      proxy = undefined
      held = []
      for (const s of sockets) s.destroy()
      return
    }
    if (!proxy) await listen()
    if (next === 'forward') {
      for (const deliver of held) deliver()
      held = []
    }
  }

  const timed = async (
    method: 'GET' | 'POST',
    url: string,
    withCookie = true
  ) => {
    const started = Date.now()
    const res = await app.inject({
      method,
      url,
      headers: withCookie ? { cookie } : {},
      payload:
        method === 'POST'
          ? { email: 'admin@ormod.local', password: OWNER_PASSWORD }
          : undefined,
    })
    return { res, ms: Date.now() - started }
  }

  beforeAll(async () => {
    containers = await startContainers()
    target = new URL(containers.redisUrl)
    await listen()

    setAppEnv({
      DATABASE_URL: containers.databaseUrl,
      REDIS_URL: `redis://127.0.0.1:${port}`,
    })

    app = await bootApp()
  }, 180_000)

  afterAll(async () => {
    await app?.close()
    proxy?.close()
    for (const s of sockets) s.destroy()
  })

  it('serves the first requests after boot', async () => {
    await createAccount(app, {
      email: 'admin@ormod.local',
      password: OWNER_PASSWORD,
    })
    const signedIn = await signIn(app, 'admin@ormod.local', OWNER_PASSWORD)
    expect(signedIn.res.statusCode).toBe(200)
    cookie = signedIn.cookie
    const status = await timed('GET', '/api/docs/json')
    expect(status.res.statusCode).toBe(200)
  }, 30_000)

  for (const mode of ['refuse', 'blackhole'] as const) {
    it(`fails fast while redis ${mode === 'refuse' ? 'refuses connections' : 'accepts and never answers'}`, async () => {
      await setMode(mode)
      // let the client notice a dropped connection before measuring
      await new Promise((resolve) => {
        return setTimeout(resolve, 300)
      })

      const docs = await timed('GET', '/api/docs/json')
      expect(docs.res.statusCode).toBe(500)
      expect(docs.ms).toBeLessThan(MAX_MS)

      for (const [method, url] of [
        ['GET', '/api/auth/get-session'],
        ['POST', '/api/auth/sign-in/email'],
      ] as const) {
        const { res, ms } = await timed(method, url)
        expect(res.statusCode, url).toBeGreaterThanOrEqual(500)
        expect(ms, url).toBeLessThan(MAX_MS)
      }

      const health = await timed('GET', '/api/health', false)
      expect(health.res.statusCode).toBe(200)
      expect(health.ms).toBeLessThan(MAX_MS)

      await setMode('forward')
      await vi.waitFor(
        async () => {
          const { res } = await timed('GET', '/api/docs/json')
          expect(res.statusCode).toBe(200)
        },
        { timeout: 8_000, interval: 250 }
      )
    }, 60_000)
  }
})
