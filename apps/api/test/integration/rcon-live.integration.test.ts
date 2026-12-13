import { randomUUIDv7 } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { chatMessage, eq, organization, server } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import type { ServerInfo } from 'ormod-rcon'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { writeFrames, writeInfo } from '../../src/rcon/timeseries.js'
import { createAccount, signIn, startApp } from '../helpers/integration.js'
import type { StubRcon } from '../helpers/stub-rcon.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const STEAM = '76561198000000001'
const LOCATION = { x: 1, y: 2, z: 3 }
const ONLINE = { state: 'online', lastError: null } as const

const INFO = {
  serverName: 'Brazen',
  version: '1.0.0',
  maxPlayers: 32,
  players: 5,
  connections: 6,
  uptimeMs: 100_000,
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

interface Message {
  event?: string
  id?: string
  data?: unknown
}

// reads an event-stream response and collects its messages
const open: AbortController[] = []

const openStream = async (url: string, cookie: string) => {
  const controller = new AbortController()
  open.push(controller)
  const res = await fetch(url, {
    headers: {
      cookie,
      accept: 'text/event-stream',
      'accept-encoding': 'gzip',
    },
    signal: controller.signal,
  })
  const messages: Message[] = []
  if (res.status === 200) {
    const decoder = new TextDecoder()
    let buffer = ''
    void (async () => {
      try {
        for await (const chunk of res.body!) {
          buffer += decoder.decode(chunk, { stream: true })
          const frames = buffer.split('\n\n')
          buffer = frames.pop()!
          for (const frame of frames) {
            const message: Message = {}
            for (const line of frame.split('\n')) {
              if (line.startsWith('event: ')) message.event = line.slice(7)
              if (line.startsWith('id: ')) message.id = line.slice(4)
              if (line.startsWith('data: ')) {
                message.data = JSON.parse(line.slice(6))
              }
            }
            if (message.event) messages.push(message)
          }
        }
      } catch {
        // aborting the request ends the read
      }
    })()
  }
  return {
    res,
    messages,
    close: () => {
      return controller.abort()
    },
  }
}

describe('live streams and metrics', () => {
  let app: FastifyInstance
  let base = ''
  let cookie = ''
  let organizationId = ''
  let otherOrganizationId = ''
  let counter = 0
  const stubs = stubFactory()

  const makeServer = async (
    organization = organizationId
  ): Promise<{ id: string; stub: StubRcon }> => {
    counter += 1
    const id = randomUUIDv7()
    const [row] = await app.db
      .insert(server)
      .values({
        id,
        organizationId: organization,
        name: `Live ${counter}`,
        host: `live${counter}.example.com`,
        port: 27_015,
        password: app.encrypter.encrypt('secret', id),
        enabled: false,
      })
      .returning()
    await app.rcon.create({ ...row!, enabled: true })
    const stub = stubs.latest(`live${counter}.example.com`)!
    stub.handlers.set('serverinfo', () => {
      return INFO
    })
    stub.handlers.set('getplayers', () => {
      return { players: [] }
    })
    return { id, stub }
  }
  const infoEvents = (messages: Message[], serverId: string) => {
    return messages.filter((m) => {
      return (
        m.event === 'info' &&
        (m.data as { serverId: string }).serverId === serverId
      )
    })
  }
  const names = (messages: Message[]) => {
    return messages.map((m) => {
      return m.event
    })
  }

  // the app keeps its own bus listeners (webhooks), streams add to those
  const own = { status: 0, info: 0, record: 0 }
  const streamListeners = (event: keyof typeof own) => {
    return app.live.listenerCount(event) - own[event]
  }

  beforeAll(async () => {
    const started = await startApp(
      {},
      { createRcon: stubs.createRcon, infoIntervalMs: 40 }
    )
    app = started.app
    base = await app.listen({ port: 0, host: '127.0.0.1' })
    for (const event of ['status', 'info', 'record'] as const) {
      own[event] = app.live.listenerCount(event)
    }
    await createAccount(app, {
      email: 'owner@example.com',
      password: 'live-test-password',
    })
    cookie = (await signIn(app, 'owner@example.com', 'live-test-password'))
      .cookie
    const [org] = await app.db
      .select({ id: organization.id })
      .from(organization)
    organizationId = org!.id
    otherOrganizationId = randomUUIDv7()
    await app.db.insert(organization).values({
      id: otherOrganizationId,
      name: 'Other',
      slug: 'other',
      createdAt: new Date(),
    })
  })

  afterEach(() => {
    for (const controller of open.splice(0)) controller.abort()
  })

  afterAll(async () => {
    await app.close()
  })

  describe('server list stream', () => {
    it('sends status changes for its own organization only', async () => {
      const stream = await openStream(`${base}/api/servers/stream`, cookie)
      expect(stream.res.headers.get('content-type')).toContain(
        'text/event-stream'
      )
      app.live.emit('status', {
        serverId: 'foreign',
        organizationId: otherOrganizationId,
        status: ONLINE,
      })
      app.live.emit('status', {
        serverId: 'mine',
        organizationId,
        status: ONLINE,
      })

      await vi.waitFor(() => {
        return expect(stream.messages).toHaveLength(1)
      })
      await sleep(50)
      expect(stream.messages).toEqual([
        { event: 'status', data: { serverId: 'mine', status: ONLINE } },
      ])
      stream.close()
    })

    it('sends info for the community servers and not for others', async () => {
      const { id, stub } = await makeServer()
      const stream = await openStream(`${base}/api/servers/stream`, cookie)
      stub.becomeReady()
      app.live.emit('info', {
        serverId: 'foreign',
        organizationId: otherOrganizationId,
        info: INFO as ServerInfo,
      })

      await vi.waitFor(() => {
        return expect(infoEvents(stream.messages, id)).not.toHaveLength(0)
      })
      expect(infoEvents(stream.messages, id)[0]).toEqual({
        event: 'info',
        data: { serverId: id, info: INFO },
      })
      expect(infoEvents(stream.messages, 'foreign')).toEqual([])
      stream.close()
    })

    it('sends the current status and last info when a client connects', async () => {
      const { id, stub } = await makeServer()
      const down = await makeServer()
      stub.becomeReady()
      await vi.waitFor(() => {
        return expect(app.rcon.lastInfo(id)).toEqual(INFO)
      })
      expect(app.rcon.lastInfo(down.id)).toBeUndefined()

      const stream = await openStream(`${base}/api/servers/stream`, cookie)
      await vi.waitFor(() => {
        return expect(infoEvents(stream.messages, id)).not.toHaveLength(0)
      })
      const mine = (serverId: string) => {
        return stream.messages.filter((m) => {
          return (m.data as { serverId: string }).serverId === serverId
        })
      }
      expect(mine(id)[0]).toEqual({
        event: 'status',
        data: { serverId: id, status: ONLINE },
      })
      expect(mine(down.id)).toEqual([
        {
          event: 'status',
          data: {
            serverId: down.id,
            status: { state: 'connecting', lastError: null },
          },
        },
      ])
      stream.close()
    })

    it('does not compress the event stream', async () => {
      const stream = await openStream(`${base}/api/servers/stream`, cookie)
      expect(stream.res.headers.get('content-encoding')).toBeNull()
      stream.close()
    })

    it('removes its listener when the client leaves', async () => {
      await vi.waitFor(() => {
        return expect(streamListeners('status')).toBe(0)
      })
      const stream = await openStream(`${base}/api/servers/stream`, cookie)
      expect(streamListeners('status')).toBe(1)
      stream.close()
      await vi.waitFor(() => {
        return expect(streamListeners('status')).toBe(0)
      })
    })

    it('refuses a client that is not signed in', async () => {
      const res = await fetch(`${base}/api/servers/stream`, {
        headers: { accept: 'text/event-stream' },
      })
      expect(res.status).toBe(401)
    })
  })

  describe('server stream', () => {
    it('sends every topic with its event name, id and row', async () => {
      const { id, stub } = await makeServer()
      const stream = await openStream(
        `${base}/api/servers/${id}/stream`,
        cookie
      )

      stub.becomeReady()
      stub.gameEvent(
        {
          name: 'player.join',
          steamId: STEAM,
          displayName: 'Alex',
          ip: '1.2.3.4',
        },
        'join-1'
      )
      stub.gameEvent(
        {
          name: 'player.chat',
          steamId: STEAM,
          displayName: 'Alex',
          channel: 'global',
          message: 'hello',
        },
        'chat-1'
      )
      stub.gameEvent(
        {
          name: 'player.death',
          steamId: STEAM,
          location: LOCATION,
          cause: 'fall',
        },
        'death-1'
      )
      stub.gameEvent(
        {
          name: 'anticheat.alert',
          steamId: STEAM,
          violation: 'speed',
          location: LOCATION,
        },
        'alert-1'
      )
      stub.gameEvent(
        { name: 'player.kick', steamId: STEAM, reason: 'afk' },
        'kick-1'
      )

      await vi.waitFor(() => {
        expect(new Set(names(stream.messages))).toEqual(
          new Set([
            'status',
            'info',
            'session',
            'chat',
            'death',
            'anticheat',
            'game_audit',
          ])
        )
      })
      const chat = stream.messages.find((m) => {
        return m.event === 'chat'
      })!
      const [row] = await app.db
        .select()
        .from(chatMessage)
        .where(eq(chatMessage.serverId, id))
      expect(chat.id).toBe(row!.id)
      expect(chat.data).toMatchObject({
        id: row!.id,
        steamId: STEAM,
        message: 'hello',
      })
      expect(
        stream.messages.find((m) => {
          return m.event === 'info'
        })!.data
      ).toEqual(INFO)
      expect(
        stream.messages.find((m) => {
          return m.event === 'status'
        })!.data
      ).toEqual({
        state: 'online',
        lastError: null,
      })
      stream.close()
    })

    it("does not deliver another server's events", async () => {
      const first = await makeServer()
      const second = await makeServer()
      const stream = await openStream(
        `${base}/api/servers/${first.id}/stream`,
        cookie
      )
      second.stub.gameEvent(
        {
          name: 'player.chat',
          steamId: STEAM,
          displayName: 'Alex',
          channel: 'global',
          message: 'elsewhere',
        },
        'chat-2'
      )
      await sleep(150)
      expect(names(stream.messages)).not.toContain('chat')
      stream.close()
    })

    it('removes its listeners when the client leaves', async () => {
      const { id } = await makeServer()
      await vi.waitFor(() => {
        return expect(streamListeners('record')).toBe(0)
      })
      const stream = await openStream(
        `${base}/api/servers/${id}/stream`,
        cookie
      )
      expect(streamListeners('status')).toBe(1)
      expect(streamListeners('info')).toBe(1)
      expect(streamListeners('record')).toBe(1)
      stream.close()
      await vi.waitFor(() => {
        expect(streamListeners('status')).toBe(0)
        expect(streamListeners('info')).toBe(0)
        expect(streamListeners('record')).toBe(0)
      })
    })
    it("answers 404 for another organization's server", async () => {
      const { id } = await makeServer(otherOrganizationId)
      const stream = await openStream(
        `${base}/api/servers/${id}/stream`,
        cookie
      )
      expect(stream.res.status).toBe(404)
      expect((await stream.res.json()).code).toBe('SERVER_NOT_FOUND')
    })
  })

  describe('metrics', () => {
    const get = async (id: string, query: string) => {
      const res = await app.inject({
        method: 'GET',
        url: `/api/servers/${id}/metrics?${query}`,
        headers: { cookie },
      })
      return { status: res.statusCode, body: res.json() }
    }

    it('reads the raw series for a short range', async () => {
      const { id } = await makeServer()
      const now = Date.now()
      for (let second = 4; second > 0; second -= 1) {
        await writeFrames(app.redis, id, {
          start: now - second * 1000,
          cpu: 12,
          frames: Array.from({ length: 120 }, () => {
            return 8333
          }),
        })
      }
      const { status, body } = await get(
        id,
        `metric=frames&from=${now - 5000}&to=${now}`
      )
      expect(status).toBe(200)
      expect(body.bucketMs).toBeCloseTo(8.33, 1)
      expect(body.avg).toHaveLength(480)
      expect(body.avg[0]).toEqual([expect.any(Number), 8.333])
      expect(body.max).toBeUndefined()
    })

    it('reads the 100ms tier for a minute and the 1m tier for hours', async () => {
      const { id } = await makeServer()
      const now = Date.now()
      for (let second = 4; second > 0; second -= 1) {
        await writeFrames(app.redis, id, {
          start: now - second * 1000,
          cpu: 12,
          frames: Array.from({ length: 120 }, () => {
            return 8333
          }),
        })
      }

      const minute = await get(
        id,
        `metric=frames&from=${now - 60_000}&to=${now}`
      )
      expect(minute.body.bucketMs).toBe(100)
      expect(minute.body.avg.length).toBeGreaterThan(0)
      expect(minute.body.max).toHaveLength(minute.body.avg.length)

      const hours = await get(
        id,
        `metric=frames&from=${now - 2 * 3_600_000}&to=${now}`
      )
      expect(hours.body.bucketMs).toBe(60_000)
      expect(hours.body.avg.length).toBeGreaterThan(0)
      expect(hours.body.max.length).toBeGreaterThan(0)
    })

    it('returns one aggregation for a serverinfo metric', async () => {
      const { id } = await makeServer()
      const now = Date.now()
      await writeInfo(app.redis, id, INFO, now - 1000)

      const recent = await get(
        id,
        `metric=players&from=${now - 3_600_000}&to=${now}`
      )
      expect(recent.body.bucketMs).toBe(5000)
      expect(recent.body).toEqual({ bucketMs: 5000, avg: [[now - 1000, 5]] })

      const day = await get(
        id,
        `metric=frameMaxMs&from=${now - 2 * 3_600_000}&to=${now}`
      )
      expect(day.body.bucketMs).toBe(60_000)
      expect(day.body).toEqual({
        bucketMs: 60_000,
        max: [[expect.any(Number), 40]],
      })
    })

    it('defaults to the last hour', async () => {
      const { id } = await makeServer()
      const { status, body } = await get(id, 'metric=cpu')
      expect(status).toBe(200)
      expect(body).toEqual({ bucketMs: 1000, avg: [] })
    })

    it('rejects an unknown metric and an inverted range', async () => {
      const { id } = await makeServer()
      expect((await get(id, 'metric=bogus')).status).toBe(400)
      expect((await get(id, 'metric=cpu&from=2000&to=1000')).status).toBe(400)
    })

    it("answers 404 for another organization's server", async () => {
      const { id } = await makeServer(otherOrganizationId)
      const { status, body } = await get(id, 'metric=cpu')
      expect(status).toBe(404)
      expect(body.code).toBe('SERVER_NOT_FOUND')
    })
  })
})
