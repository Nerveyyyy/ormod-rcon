import { randomUUIDv7 } from 'node:crypto'
import {
  connectionGap,
  createDatabase,
  createEncrypter,
  eq,
  loadMasterKeyFromEnv,
  server,
} from '@ormod/database'
import { createRedisClient } from '@ormod/redis'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { ConnectionStatus } from '../../src/rcon/status.js'
import {
  bootApp,
  createAccount,
  setAppEnv,
  signIn,
  startContainers,
} from '../helpers/integration.js'
import type { StubRcon } from '../helpers/stub-rcon.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const PASSWORD = 'rcon-test-password'
const START = 1_700_000_000_000

const INFO = {
  serverName: 'Brazen',
  version: '1.0.0',
  maxPlayers: 32,
  players: 5,
  connections: 6,
  fps: 59,
  frameMs: 16.5,
  frameMaxMs: 40,
  memory: 1000,
  monoHeap: 500,
  totalAllocated: 400,
  gcCount: 7,
  entities: 1200,
  networkObjects: 300,
  robots: 4,
  vehicles: 2,
}

describe('rcon connection manager', () => {
  let app: FastifyInstance
  let redisUrl = ''
  let cookie = ''
  let counter = 0
  const stubs = stubFactory()
  const statusLog: { serverId: string; state: string }[] = []
  let bootEnabled = ''
  let bootDisabled = ''
  let redisHandle: ReturnType<typeof createRedisClient>

  const ts = (...args: (string | number)[]) => {
    return redisHandle.client.call(...(args.map(String) as [string]))
  }
  const exists = async (key: string) => {
    return (await redisHandle.client.exists(key)) === 1
  }
  const states = (serverId: string) => {
    return statusLog
      .filter((e) => {
        return e.serverId === serverId
      })
      .map((e) => {
        return e.state
      })
  }
  const gaps = (serverId: string) => {
    return app.db
      .select()
      .from(connectionGap)
      .where(eq(connectionGap.serverId, serverId))
  }
  const api = (
    method: 'POST' | 'PATCH' | 'DELETE',
    url: string,
    body?: object
  ) => {
    return app.inject({ method, url, headers: { cookie }, payload: body })
  }
  const create = async (overrides: Record<string, unknown> = {}) => {
    counter += 1
    const res = await api('POST', '/api/servers', {
      name: `Server ${counter}`,
      host: `api${counter}.example.com`,
      port: 27_015,
      password: `secret-${counter}`,
      ...overrides,
    })
    expect(res.statusCode).toBe(201)
    return res.json() as {
      id: string
      host: string
      enabled: boolean
      status: ConnectionStatus
    }
  }
  const online = async (host: string): Promise<StubRcon> => {
    const stub = stubs.latest(host)!
    stub.handlers.set('serverinfo', () => {
      return INFO
    })
    stub.becomeReady()
    await vi.waitFor(() => {
      expect(
        stub.sent.some((c) => {
          return c.cmd === 'watchframes'
        })
      ).toBe(true)
    })
    return stub
  }

  beforeAll(async () => {
    const containers = await startContainers()
    redisUrl = containers.redisUrl
    setAppEnv({
      DATABASE_URL: containers.databaseUrl,
      REDIS_URL: containers.redisUrl,
    })
    const encrypter = createEncrypter(
      loadMasterKeyFromEnv(process.env.ORMOD_SECRET_KEY)
    )
    const { db, pg } = await createDatabase({
      connectionString: containers.databaseUrl,
      max: 1,
    })
    bootEnabled = randomUUIDv7()
    bootDisabled = randomUUIDv7()
    const base = { organizationId: 'seed', port: 27_015, secure: false }
    await db.insert(server).values([
      {
        ...base,
        id: bootEnabled,
        name: 'Boot on',
        host: 'boot-on.example.com',
        password: encrypter.encrypt('boot-secret', bootEnabled),
      },
      {
        ...base,
        id: bootDisabled,
        name: 'Boot off',
        host: 'boot-off.example.com',
        enabled: false,
        password: encrypter.encrypt('other-secret', bootDisabled),
      },
    ])
    await pg.end()

    redisHandle = createRedisClient(redisUrl)
    app = await bootApp({
      createRcon: stubs.createRcon,
      infoIntervalMs: 40,
    })
    app.rcon.on('status', ({ serverId, status }) => {
      statusLog.push({ serverId, state: status.state })
    })
    await createAccount(app, {
      email: 'owner@example.com',
      password: PASSWORD,
    })
    cookie = (await signIn(app, 'owner@example.com', PASSWORD)).cookie
  })

  afterAll(async () => {
    await app.close()
    await redisHandle.close()
  })

  it('connects enabled servers on boot and skips disabled ones', async () => {
    expect(stubs.all('boot-on.example.com')).toHaveLength(1)
    expect(stubs.all('boot-off.example.com')).toHaveLength(0)
    expect(app.rcon.status(bootEnabled).state).toBe('connecting')
    expect(app.rcon.status(bootDisabled).state).toBe('disabled')
    expect(await exists(`ts:${bootEnabled}:frames`)).toBe(true)
    expect(await exists(`ts:${bootDisabled}:frames`)).toBe(false)
  })

  it('hands the decrypted password to createRcon', async () => {
    expect(stubs.latest('boot-on.example.com')?.options).toMatchObject({
      host: 'boot-on.example.com',
      port: 27_015,
      password: 'boot-secret',
      secure: false,
    })
    const made = await create({ password: 'typed-secret' })
    expect(stubs.latest(made.host)?.options.password).toBe('typed-secret')
  })

  it('moves through connecting, online, retrying and online', async () => {
    const stub = await online('boot-on.example.com')
    stub.drop('DISCONNECTED', true)
    expect(app.rcon.status(bootEnabled)).toEqual({
      state: 'retrying',
      lastError: 'DISCONNECTED',
    })
    stub.becomeReady()
    expect(states(bootEnabled)).toEqual(['online', 'retrying', 'online'])
    expect(app.rcon.statuses().get(bootEnabled)?.state).toBe('online')
  })

  it('opens a gap on a drop and closes it on ready', async () => {
    const stub = stubs.latest('boot-on.example.com')!
    stub.drop()
    await vi.waitFor(async () => {
      const open = (await gaps(bootEnabled)).filter((g) => {
        return !g.endedAt
      })
      expect(open).toHaveLength(1)
      expect(open[0]?.cause).toBe('socket_drop')
    })
    stub.drop()
    stub.becomeReady()
    await vi.waitFor(async () => {
      const rows = await gaps(bootEnabled)
      expect(rows.length).toBeGreaterThan(0)
      expect(
        rows.every((g) => {
          return g.endedAt
        })
      ).toBe(true)
    })
  })

  it('names the cause shutdown_event after a server.shutdown event', async () => {
    const stub = stubs.latest('boot-on.example.com')!
    stub.gameEvent({ name: 'server.shutdown' })
    stub.drop()
    await vi.waitFor(async () => {
      const open = (await gaps(bootEnabled)).filter((g) => {
        return !g.endedAt
      })
      expect(
        open.map((g) => {
          return g.cause
        })
      ).toEqual(['shutdown_event'])
    })
    stub.becomeReady()
    await vi.waitFor(async () => {
      expect(
        (await gaps(bootEnabled)).every((r) => {
          return r.endedAt
        })
      ).toBe(true)
    })
  })

  it('stops on auth_failed until the password changes', async () => {
    const made = await create()
    const first = await online(made.host)
    first.drop('AUTH_FAILED', false)
    expect(app.rcon.status(made.id)).toEqual({
      state: 'auth_failed',
      lastError: 'AUTH_FAILED',
    })
    await vi.waitFor(async () => {
      expect(
        (await gaps(made.id)).map((g) => {
          return g.cause
        })
      ).toEqual(['auth_failed'])
    })
    await new Promise((resolve) => {
      return setTimeout(resolve, 100)
    })
    expect(app.rcon.status(made.id).state).toBe('auth_failed')
    expect(stubs.all(made.host)).toHaveLength(1)

    const res = await api('PATCH', `/api/servers/${made.id}`, {
      password: 'new-secret',
    })
    expect(res.json().status.state).toBe('connecting')
    expect(stubs.all(made.host)).toHaveLength(2)
    expect(stubs.latest(made.host)?.options.password).toBe('new-secret')
  })

  it('writes no gap for a server that never got online', async () => {
    const made = await create()
    const stub = stubs.latest(made.host)!
    stub.drop('DISCONNECTED', true)
    stub.drop('AUTH_FAILED', false)
    expect(app.rcon.status(made.id).state).toBe('auth_failed')
    await new Promise((resolve) => {
      return setTimeout(resolve, 100)
    })
    expect(await gaps(made.id)).toHaveLength(0)
  })

  it('writes no gap when the panel closes the connection itself', async () => {
    const made = await create()
    const stub = await online(made.host)
    const other = await create()
    const otherStub = await online(other.host)

    const off = await api('PATCH', `/api/servers/${made.id}`, {
      enabled: false,
    })
    expect(off.json()).toMatchObject({
      enabled: false,
      status: { state: 'disabled' },
    })
    expect(stub.disconnected).toBe(true)

    await api('DELETE', `/api/servers/${other.id}`)
    expect(otherStub.disconnected).toBe(true)
    expect(await gaps(made.id)).toHaveLength(0)
    expect(await gaps(other.id)).toHaveLength(0)
  })

  it('writes server.frames to timeseries with the compaction rules', async () => {
    const stub = stubs.latest('boot-on.example.com')!
    stub.gameEvent({
      name: 'server.frames',
      start: START,
      frame: 1,
      cpu: 12.5,
      frames: [8333, 8333, 8334],
    } as { name: string })
    const key = `ts:${bootEnabled}:frames`
    await vi.waitFor(async () => {
      expect(await ts('TS.RANGE', key, '-', '+')).toEqual([
        [START + 8, '8.333'],
        [START + 16, '8.333'],
        [START + 25, '8.334'],
      ])
    })
    expect(await ts('TS.GET', `ts:${bootEnabled}:cpu`)).toEqual([START, '12.5'])

    const info = (await ts('TS.INFO', key)) as unknown[]
    const rules = (info[info.indexOf('rules') + 1] as string[][]).map((r) => {
      return r[0]
    })
    expect([...rules].sort()).toEqual(
      ['100ms', '500ms', '1s', '1m', '1h']
        .flatMap((tier) => {
          return [`max:${tier}`, `avg:${tier}`]
        })
        .map((suffix) => {
          return `ts:${bootEnabled}:frames:${suffix}`
        })
        .sort()
    )
    expect(info[info.indexOf('retentionTime') + 1]).toBe(6 * 3_600_000)
    expect(info[info.indexOf('duplicatePolicy') + 1]).toBe('max')
    const fine = (await ts('TS.INFO', `${key}:max:100ms`)) as unknown[]
    expect(fine[fine.indexOf('retentionTime') + 1]).toBe(24 * 3_600_000)
    const forever = (await ts('TS.INFO', `${key}:avg:1h`)) as unknown[]
    expect(forever[forever.indexOf('retentionTime') + 1]).toBe(0)
  })

  it('writes serverinfo metrics and updates reported fields only on change', async () => {
    const made = await create()
    const stub = await online(made.host)
    const read = async () => {
      const [row] = await app.db
        .select()
        .from(server)
        .where(eq(server.id, made.id))
      return row!
    }
    await vi.waitFor(async () => {
      expect(await read()).toMatchObject({
        reportedName: 'Brazen',
        reportedVersion: '1.0.0',
        maxPlayers: 32,
      })
    })
    const players = (await ts('TS.GET', `ts:${made.id}:players`)) as string[]
    expect(players[1]).toBe('5')
    expect(await ts('TS.GET', `ts:${made.id}:frameMs`)).toEqual([
      players[0],
      '16.5',
    ])

    const settled = (await read()).updatedAt
    const sentBefore = stub.sent.filter((c) => {
      return c.cmd === 'serverinfo'
    }).length
    await vi.waitFor(() => {
      const sent = stub.sent.filter((c) => {
        return c.cmd === 'serverinfo'
      }).length
      expect(sent).toBeGreaterThanOrEqual(sentBefore + 3)
    })
    expect((await read()).updatedAt).toEqual(settled)

    stub.handlers.set('serverinfo', () => {
      return { ...INFO, maxPlayers: 64 }
    })
    await vi.waitFor(async () => {
      expect((await read()).maxPlayers).toBe(64)
    })
  })

  it('keeps ticking after a failed serverinfo', async () => {
    const made = await create()
    const stub = await online(made.host)
    let calls = 0
    stub.handlers.set('serverinfo', () => {
      calls += 1
      if (calls === 1) throw new Error('timed out')
      return INFO
    })
    await vi.waitFor(async () => {
      expect(await exists(`ts:${made.id}:players`)).toBe(true)
      expect(await ts('TS.GET', `ts:${made.id}:players`)).toHaveLength(2)
    })
    expect(calls).toBeGreaterThan(1)
  })

  it('stops the serverinfo timer when the connection drops', async () => {
    const made = await create()
    const stub = await online(made.host)
    stub.drop()
    await new Promise((resolve) => {
      return setTimeout(resolve, 60)
    })
    const sent = stub.sent.length
    await new Promise((resolve) => {
      return setTimeout(resolve, 150)
    })
    expect(stub.sent.length).toBe(sent)
  })

  describe('servers api', () => {
    it('creates enabled by default and exposes the status', async () => {
      const made = await create()
      expect(made).toMatchObject({
        enabled: true,
        status: { state: 'connecting', lastError: null },
      })
      expect(await exists(`ts:${made.id}:frames`)).toBe(true)
      expect(await exists(`ts:${made.id}:vehicles:avg:1h`)).toBe(true)
      expect(await exists(`ts:${made.id}:save`)).toBe(true)

      const list = await app.inject({
        method: 'GET',
        url: '/api/servers?limit=100',
        headers: { cookie },
      })
      const item = list.json().items.find((s: { id: string }) => {
        return s.id === made.id
      })
      expect(item.status.state).toBe('connecting')
    })

    it('creates a disabled server without connecting', async () => {
      const made = await create({ enabled: false })
      expect(made).toMatchObject({
        enabled: false,
        status: { state: 'disabled' },
      })
      expect(stubs.all(made.host)).toHaveLength(0)
    })

    it('reconnects only when a connection setting changes', async () => {
      const made = await create()
      const rename = await api('PATCH', `/api/servers/${made.id}`, {
        name: 'Renamed',
      })
      expect(rename.statusCode).toBe(200)
      expect(stubs.all(made.host)).toHaveLength(1)

      await api('PATCH', `/api/servers/${made.id}`, { port: 27_016 })
      expect(stubs.all(made.host)).toHaveLength(2)
      expect(stubs.latest(made.host)?.options.port).toBe(27_016)
      expect(stubs.all(made.host)[0]?.disconnected).toBe(true)

      await api('PATCH', `/api/servers/${made.id}`, { secure: true })
      expect(stubs.all(made.host)).toHaveLength(3)

      await api('PATCH', `/api/servers/${made.id}`, { enabled: false })
      expect(app.rcon.status(made.id).state).toBe('disabled')
      const on = await api('PATCH', `/api/servers/${made.id}`, {
        enabled: true,
      })
      expect(on.json().status.state).toBe('connecting')
      expect(stubs.all(made.host)).toHaveLength(4)
    })

    it('removes the connection and the series on delete', async () => {
      const made = await create()
      const stub = stubs.latest(made.host)!
      expect(await exists(`ts:${made.id}:frames`)).toBe(true)
      const res = await api('DELETE', `/api/servers/${made.id}`)
      expect(res.statusCode).toBe(204)
      expect(stub.disconnected).toBe(true)
      expect(app.rcon.statuses().has(made.id)).toBe(false)
      expect(await redisHandle.client.keys(`ts:${made.id}:*`)).toEqual([])
    })
  })

  it('applies a changed retention to existing series on boot', async () => {
    const { ensureSeries } = await import('../../src/rcon/timeseries.js')
    await ensureSeries(redisHandle.client, bootEnabled, {
      rawHours: 2,
      fineHours: 3,
    })
    const key = `ts:${bootEnabled}:frames`
    const info = (await ts('TS.INFO', key)) as unknown[]
    expect(info[info.indexOf('retentionTime') + 1]).toBe(2 * 3_600_000)
    const rules = (info[info.indexOf('rules') + 1] as unknown[]).length
    expect(rules).toBe(10)
  })
})
