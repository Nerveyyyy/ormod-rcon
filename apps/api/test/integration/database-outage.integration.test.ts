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
const MAX_MS = 7_000

// A proxy in front of postgres that can be closed and reopened on the same
// port, so the app's pool sees a real refused connection and a real recovery.
describe('postgres outage', () => {
  let containers: Containers
  let proxy: Server | undefined
  let port = 0
  let target: URL
  const sockets = new Set<Socket>()
  let app: FastifyInstance
  let cookie: string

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
      client.pipe(upstream)
      upstream.pipe(client)
    })
    await new Promise<void>((resolve) => {
      server.listen(port, '127.0.0.1', resolve)
    })
    port = (server.address() as { port: number }).port
    proxy = server
  }

  const cut = (): void => {
    proxy?.close()
    proxy = undefined
    for (const s of sockets) s.destroy()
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
    target = new URL(containers.databaseUrl)
    await listen()
    const viaProxy = new URL(containers.databaseUrl)
    viaProxy.hostname = '127.0.0.1'
    viaProxy.port = String(port)

    setAppEnv({
      DATABASE_URL: viaProxy.toString(),
      REDIS_URL: containers.redisUrl,
    })
    app = await bootApp()
  }, 180_000)

  afterAll(async () => {
    await app?.close()
    cut()
  })

  it('serves requests and reports ready while postgres is up', async () => {
    await createAccount(app, {
      email: 'admin@ormod.local',
      password: OWNER_PASSWORD,
    })
    const signedIn = await signIn(app, 'admin@ormod.local', OWNER_PASSWORD)
    expect(signedIn.res.statusCode).toBe(200)
    cookie = signedIn.cookie

    expect((await timed('GET', '/api/docs/json')).res.statusCode).toBe(200)
    const ready = await timed('GET', '/api/ready', false)
    expect(ready.res.statusCode).toBe(200)
    expect(ready.res.json()).toMatchObject({
      status: 'ready',
      database: true,
      redis: true,
      server: { rssBytes: expect.any(Number) },
    })
  }, 30_000)

  it('fails fast while postgres refuses connections', async () => {
    cut()
    await new Promise((resolve) => {
      return setTimeout(resolve, 300)
    })

    for (const [method, url, withCookie] of [
      ['GET', '/api/docs/json', true],
      ['POST', '/api/auth/sign-in/email', false],
    ] as const) {
      const { res, ms } = await timed(method, url, withCookie)
      expect(res.statusCode, url).toBeGreaterThanOrEqual(500)
      expect(ms, url).toBeLessThan(MAX_MS)
    }

    const ready = await timed('GET', '/api/ready', false)
    expect(ready.res.statusCode).toBe(503)
    expect(ready.res.json()).toMatchObject({ database: false, redis: true })
    expect(ready.ms).toBeLessThan(MAX_MS)

    const health = await timed('GET', '/api/health', false)
    expect(health.res.statusCode).toBe(200)
  }, 60_000)

  it('recovers when postgres is back', async () => {
    await listen()
    await vi.waitFor(
      async () => {
        const { res } = await timed('GET', '/api/ready', false)
        expect(res.statusCode).toBe(200)
      },
      { timeout: 15_000, interval: 500 }
    )
    expect((await timed('GET', '/api/docs/json')).res.statusCode).toBe(200)
  }, 60_000)
})
