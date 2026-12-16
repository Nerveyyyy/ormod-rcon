import { randomUUIDv7 } from 'node:crypto'
import {
  auditLog,
  communityAdmin,
  eq,
  organization,
  player,
  serverAdminOverride,
} from '@ormod/database'
import { createRedisClient } from '@ormod/redis'
import { Queue } from 'bullmq'
import type { FastifyInstance } from 'fastify'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import {
  asMember,
  asUser,
  call,
  insertServer,
  settle,
  startApp,
} from '../helpers/integration.js'
import type { StubRcon } from '../helpers/stub-rcon.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const ALEX = '76561198000000101'
const BLAIR = '76561198000000102'
const STRANGER = '76561198000000103'

interface Entry {
  steamId: string
  permission: string
}

describe('/api/community/admins', () => {
  let app: FastifyInstance
  let owner = ''
  let admin = ''
  let manager = ''
  let organizationId = ''
  let counter = 0
  let queue: Queue
  let queueRedis: ReturnType<typeof createRedisClient>
  const stubs = stubFactory()
  const games = new Map<string, Entry[]>()
  const made: string[] = []

  const makeServer = async (online = true) => {
    counter += 1
    const res = await call(app, owner, 'POST', '/api/servers', {
      name: `Admins ${counter}`,
      host: `admins${counter}.example.com`,
      port: 27_015,
      password: 'rcon-secret',
    })
    expect(res.statusCode).toBe(201)
    const { id, host } = res.json() as { id: string; host: string }
    made.push(id)
    const stub = stubs.latest(host)!
    const list: Entry[] = []
    games.set(id, list)
    stub.handlers.set('getadmins', () => {
      return { admins: list }
    })
    stub.handlers.set('setpermissions', (data) => {
      const { steamId, permission } = data as Entry
      const found = list.find((entry) => {
        return entry.steamId === steamId
      })
      if (found) {
        found.permission = permission
      } else {
        list.push({ steamId, permission })
      }
    })
    stub.handlers.set('removepermissions', (data) => {
      const { steamId } = data as Entry
      const at = list.findIndex((entry) => {
        return entry.steamId === steamId
      })
      if (at >= 0) list.splice(at, 1)
    })
    if (online) await connect(id, stub)
    return { id, stub, list }
  }

  const connect = async (id: string, stub: StubRcon) => {
    stub.becomeReady()
    await vi.waitFor(() => {
      expect(app.rcon.status(id).state).toBe('online')
    })
    await settle(app, stub)
  }

  const level = (id: string, steamId: string) => {
    return games.get(id)?.find((entry) => {
      return entry.steamId === steamId
    })?.permission
  }

  const sentCount = (stub: StubRcon) => {
    return stub.sent.filter((c) => {
      return c.cmd === 'setpermissions' || c.cmd === 'removepermissions'
    }).length
  }

  const put = (cookie: string, steamId: string, permission: string) => {
    return call(app, cookie, 'PUT', `/api/community/admins/${steamId}`, {
      permission,
    })
  }

  const remove = (cookie: string, steamId: string) => {
    return call(app, cookie, 'DELETE', `/api/community/admins/${steamId}`)
  }

  const overrides = (serverId: string) => {
    return app.db
      .select()
      .from(serverAdminOverride)
      .where(eq(serverAdminOverride.serverId, serverId))
  }

  beforeAll(async () => {
    const started = await startApp({}, { createRcon: stubs.createRcon })
    app = started.app
    owner = await asUser(app, 'owner')
    admin = await asUser(app, 'admin')
    manager = await asMember(app, 'manager', [
      { serverId: null, role: 'manager' },
    ])
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
    queueRedis = createRedisClient(started.containers.redisUrl, {
      maxRetriesPerRequest: null,
    })
    queue = new Queue('schedules', { connection: queueRedis.client })
  })

  afterEach(async () => {
    for (const id of made.splice(0)) {
      await call(app, owner, 'DELETE', `/api/servers/${id}`)
    }
    await app.db.delete(communityAdmin)
  })

  afterAll(async () => {
    await queue?.close()
    await queueRedis?.close()
    await app?.close()
  })

  it('sets the level on every connected server', async () => {
    const a = await makeServer()
    const b = await makeServer()
    const res = await put(owner, ALEX, 'admin')
    expect(res.statusCode, res.body).toBe(200)
    expect(res.json()).toEqual({ failedServerIds: [] })
    expect(level(a.id, ALEX)).toBe('admin')
    expect(level(b.id, ALEX)).toBe('admin')
    await vi.waitFor(async () => {
      const rows = await app.db
        .select()
        .from(auditLog)
        .where(eq(auditLog.action, 'community_admin.set'))
      expect(rows.at(-1)?.target).toBe(ALEX)
    })
  })

  it('gives a server that connects later the level', async () => {
    const a = await makeServer()
    const b = await makeServer(false)
    const res = await put(owner, ALEX, 'operator')
    expect(res.json()).toEqual({ failedServerIds: [b.id] })
    expect(level(a.id, ALEX)).toBe('operator')
    expect(level(b.id, ALEX)).toBeUndefined()

    await connect(b.id, b.stub)
    await vi.waitFor(() => {
      expect(level(b.id, ALEX)).toBe('operator')
    })
  })

  it('removes the level on a server that was offline when it connects', async () => {
    const a = await makeServer()
    const b = await makeServer()
    await put(owner, ALEX, 'admin')
    b.stub.drop('DISCONNECTED', false)
    await vi.waitFor(() => {
      expect(app.rcon.status(b.id).state).not.toBe('online')
    })

    const res = await remove(owner, ALEX)
    expect(res.json()).toEqual({ failedServerIds: [b.id] })
    expect(level(a.id, ALEX)).toBeUndefined()
    expect(level(b.id, ALEX)).toBe('admin')
    expect(await overrides(a.id)).toEqual([])
    expect(await overrides(b.id)).toHaveLength(1)

    await connect(b.id, b.stub)
    await vi.waitFor(() => {
      expect(level(b.id, ALEX)).toBeUndefined()
    })
    await vi.waitFor(async () => {
      expect(await overrides(b.id)).toEqual([])
    })
  })

  it('removes a person who is only an admin in the game', async () => {
    const a = await makeServer()
    a.list.push({ steamId: STRANGER, permission: 'admin' })
    const res = await remove(owner, STRANGER)
    expect(res.statusCode).toBe(200)
    expect(level(a.id, STRANGER)).toBeUndefined()
  })

  it('keeps a one-server exception through a reconnect', async () => {
    const a = await makeServer()
    const b = await makeServer()
    await put(owner, ALEX, 'admin')
    const res = await call(app, owner, 'POST', `/api/servers/${b.id}/admins`, {
      steamId: ALEX,
      permission: 'operator',
    })
    expect(res.statusCode, res.body).toBe(204)
    expect(await overrides(b.id)).toMatchObject([
      { steamId: ALEX, permission: 'operator' },
    ])

    b.list.length = 0
    a.list.length = 0
    for (const { id, stub } of [a, b]) {
      stub.drop()
      await connect(id, stub)
    }
    await vi.waitFor(() => {
      expect(level(a.id, ALEX)).toBe('admin')
      expect(level(b.id, ALEX)).toBe('operator')
    })
  })

  it('drops the exception when the person is not on the community list', async () => {
    const a = await makeServer()
    await call(app, owner, 'POST', `/api/servers/${a.id}/admins`, {
      steamId: ALEX,
      permission: 'admin',
    })
    expect(await overrides(a.id)).toEqual([])
  })

  it('leaves people who are not on the list alone', async () => {
    const a = await makeServer(false)
    a.list.push({ steamId: STRANGER, permission: 'admin' })
    await put(owner, ALEX, 'admin')
    await connect(a.id, a.stub)
    await vi.waitFor(() => {
      expect(level(a.id, ALEX)).toBe('admin')
    })
    expect(level(a.id, STRANGER)).toBe('admin')
    await remove(owner, BLAIR)
    expect(level(a.id, STRANGER)).toBe('admin')
  })

  it('sends nothing when the game is already right', async () => {
    const a = await makeServer()
    await put(owner, ALEX, 'admin')
    const before = sentCount(a.stub)
    expect(before).toBe(1)

    await put(owner, ALEX, 'admin')
    await remove(owner, BLAIR)
    a.stub.drop()
    await connect(a.id, a.stub)
    await vi.waitFor(() => {
      expect(
        a.stub.sent.filter((c) => {
          return c.cmd === 'getadmins'
        }).length
      ).toBeGreaterThan(2)
    })
    expect(sentCount(a.stub)).toBe(before)
  })

  describe('roles', () => {
    it('refuses an admin the server level', async () => {
      const a = await makeServer()
      const res = await put(admin, ALEX, 'server')
      expect(res.statusCode).toBe(403)
      expect(res.json().code).toBe('PERMISSION_DENIED')
      expect(level(a.id, ALEX)).toBeUndefined()
      expect((await put(owner, ALEX, 'server')).statusCode).toBe(200)
    })

    it('refuses an admin a change to a saved server level', async () => {
      const a = await makeServer()
      await put(owner, ALEX, 'server')
      expect((await put(admin, ALEX, 'admin')).statusCode).toBe(403)
      expect((await remove(admin, ALEX)).statusCode).toBe(403)
      expect(level(a.id, ALEX)).toBe('server')
      expect((await remove(owner, ALEX)).statusCode).toBe(200)
      expect(level(a.id, ALEX)).toBeUndefined()
    })

    it('refuses an admin a change to a server level held only in the game', async () => {
      const a = await makeServer()
      a.list.push({ steamId: BLAIR, permission: 'server' })
      expect((await put(admin, BLAIR, 'admin')).statusCode).toBe(403)
      expect((await remove(admin, BLAIR)).statusCode).toBe(403)
      expect(level(a.id, BLAIR)).toBe('server')
      expect(await app.db.select().from(communityAdmin)).toEqual([])
    })

    it('refuses a member with a server role', async () => {
      await makeServer()
      expect(
        (await call(app, manager, 'GET', '/api/community/admins')).statusCode
      ).toBe(403)
      expect((await put(manager, ALEX, 'operator')).statusCode).toBe(403)
      expect((await remove(manager, ALEX)).statusCode).toBe(403)
    })
  })

  it('leaves the servers of another community alone', async () => {
    const a = await makeServer()
    const [other] = await app.db
      .insert(organization)
      .values({
        id: randomUUIDv7(),
        name: 'Other',
        slug: 'other',
        createdAt: new Date(),
      })
      .returning({ id: organization.id })
    const foreign = await insertServer(app, other!.id)

    const set = await put(owner, ALEX, 'admin')
    expect(set.json()).toEqual({ failedServerIds: [] })
    const gone = await remove(owner, ALEX)
    expect(gone.json()).toEqual({ failedServerIds: [] })
    expect(await overrides(foreign)).toEqual([])
    expect(level(a.id, ALEX)).toBeUndefined()
    await app.db.delete(organization).where(eq(organization.id, other!.id))
  })

  it('lists the saved people and the admins found in the game', async () => {
    const a = await makeServer()
    const b = await makeServer(false)
    await app.db.insert(player).values({
      organizationId,
      steamId: ALEX,
      name: 'Alex',
      firstSeenAt: new Date(),
      lastSeenAt: new Date(),
    })
    await put(owner, ALEX, 'admin')
    a.list.push({ steamId: STRANGER, permission: 'operator' })

    const res = await call(app, owner, 'GET', '/api/community/admins')
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({
      items: [
        {
          steamId: ALEX,
          name: 'Alex',
          permission: 'admin',
          servers: [{ serverId: a.id, permission: 'admin' }],
        },
        {
          steamId: STRANGER,
          name: null,
          permission: null,
          servers: [{ serverId: a.id, permission: 'operator' }],
        },
      ],
      unreachedServerIds: [b.id],
    })
    await app.db.delete(player).where(eq(player.steamId, ALEX))
  })

  it('writes the exception when a scheduled job changes one server', async () => {
    const a = await makeServer()
    const b = await makeServer()
    await put(owner, ALEX, 'admin')
    const created = await call(app, owner, 'POST', '/api/schedules', {
      name: 'Exception',
      action: 'set_admin',
      params: { steamId: ALEX, permission: 'operator' },
      serverIds: [b.id],
      pattern: '0 0 1 1 *',
    })
    expect(created.statusCode, created.body).toBe(201)
    const { id } = created.json() as { id: string }

    const job = await queue.add(
      'run',
      { scheduleId: id },
      { jobId: `repeat:${id}:${Date.now()}` }
    )
    await vi.waitFor(async () => {
      expect(await job.isCompleted()).toBe(true)
    })
    expect(level(b.id, ALEX)).toBe('operator')
    expect(level(a.id, ALEX)).toBe('admin')
    expect(await overrides(b.id)).toMatchObject([
      { steamId: ALEX, permission: 'operator' },
    ])
    expect(await overrides(a.id)).toEqual([])
  })
})
