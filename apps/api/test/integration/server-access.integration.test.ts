import type { ServerGrant } from '@ormod/auth'
import type { FastifyInstance, HTTPMethods } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { asMember, asUser, call, startApp } from '../helpers/integration.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const STEAM = '76561198000000001'

type Level = 'read' | 'moderate' | 'manage'

interface Probe {
  method: HTTPMethods
  path: (serverId: string) => string
  body?: object
  // what a request that passes the gate answers on an offline server
  passes: { status: number; code?: string }
}

const OFFLINE = { status: 409, code: 'SERVER_OFFLINE' }

const PROBES: Record<Level, Probe[]> = {
  read: [
    {
      method: 'GET',
      path: (id) => {
        return `/api/servers/${id}`
      },
      passes: { status: 200 },
    },
    {
      method: 'GET',
      path: (id) => {
        return `/api/servers/${id}/logs/chat`
      },
      passes: { status: 200 },
    },
  ],
  moderate: [
    {
      method: 'POST',
      path: (id) => {
        return `/api/servers/${id}/players/${STEAM}/kick`
      },
      body: { reason: 'test' },
      passes: OFFLINE,
    },
    {
      method: 'POST',
      path: (id) => {
        return `/api/servers/${id}/announcements`
      },
      body: { message: 'hello' },
      passes: OFFLINE,
    },
  ],
  manage: [
    {
      method: 'POST',
      path: (id) => {
        return `/api/servers/${id}/time`
      },
      body: { time: 1200 },
      passes: OFFLINE,
    },
    {
      method: 'PUT',
      path: (id) => {
        return `/api/servers/${id}/settings`
      },
      body: { MaxPlayers: 20 },
      passes: OFFLINE,
    },
  ],
}

describe('server access gate', () => {
  let app: FastifyInstance
  let a = ''
  let b = ''
  let owner = ''
  let admin = ''
  const cookies: Record<string, string> = {}

  const member = async (name: string, grants: ServerGrant[]) => {
    cookies[name] = await asMember(app, name, grants)
  }

  const create = async (name: string): Promise<string> => {
    const res = await call(app, owner, 'POST', '/api/servers', {
      name,
      host: `${name.replace(' ', '-')}.example.com`,
      port: 27_015,
      password: 'rcon-secret',
    })
    expect(res.statusCode).toBe(201)
    return res.json().id
  }

  const denied = async (
    cookie: string,
    method: HTTPMethods,
    url: string,
    body?: object
  ) => {
    const res = await call(app, cookie, method, url, body)
    expect(res.statusCode).toBe(403)
    expect(res.json().code).toBe('PERMISSION_DENIED')
  }

  const passes = async (cookie: string, level: Level, serverId: string) => {
    for (const probe of PROBES[level]) {
      const res = await call(
        app,
        cookie,
        probe.method,
        probe.path(serverId),
        probe.body
      )
      expect(res.statusCode).toBe(probe.passes.status)
      if (probe.passes.code) {
        expect(res.json().code).toBe(probe.passes.code)
      }
    }
  }

  const blocked = async (cookie: string, level: Level, serverId: string) => {
    for (const probe of PROBES[level]) {
      await denied(cookie, probe.method, probe.path(serverId), probe.body)
    }
  }

  beforeAll(async () => {
    app = (await startApp({}, { createRcon: stubFactory().createRcon })).app
    owner = await asUser(app, 'owner')
    admin = await asUser(app, 'admin')
    a = await create('Server A')
    b = await create('Server B')

    await member('viewer', [{ serverId: a, role: 'viewer' }])
    await member('moderator', [{ serverId: a, role: 'moderator' }])
    await member('manager', [{ serverId: a, role: 'manager' }])
    await member('mixed', [
      { serverId: a, role: 'manager' },
      { serverId: b, role: 'viewer' },
    ])
    await member('everywhere', [
      { serverId: null, role: 'viewer' },
      { serverId: a, role: 'manager' },
    ])
    await member('nobody', [])
  })

  afterAll(async () => {
    await app?.close()
  })

  describe('viewer on one server', () => {
    it('reads that server only', async () => {
      await passes(cookies.viewer!, 'read', a)
      await blocked(cookies.viewer!, 'read', b)
    })

    it('cannot moderate or manage', async () => {
      await blocked(cookies.viewer!, 'moderate', a)
      await blocked(cookies.viewer!, 'manage', a)
      await blocked(cookies.viewer!, 'moderate', b)
      await blocked(cookies.viewer!, 'manage', b)
    })
  })

  describe('moderator on one server', () => {
    it('reads and moderates that server only', async () => {
      await passes(cookies.moderator!, 'read', a)
      await passes(cookies.moderator!, 'moderate', a)
      await blocked(cookies.moderator!, 'read', b)
      await blocked(cookies.moderator!, 'moderate', b)
    })

    it('cannot manage', async () => {
      await blocked(cookies.moderator!, 'manage', a)
      await blocked(cookies.moderator!, 'manage', b)
    })
  })

  describe('manager on one server', () => {
    it('reads, moderates and manages that server only', async () => {
      await passes(cookies.manager!, 'read', a)
      await passes(cookies.manager!, 'moderate', a)
      await passes(cookies.manager!, 'manage', a)
      await blocked(cookies.manager!, 'read', b)
      await blocked(cookies.manager!, 'moderate', b)
      await blocked(cookies.manager!, 'manage', b)
    })
  })

  describe('mixed roles', () => {
    it('judges each server by the role held there', async () => {
      await passes(cookies.mixed!, 'manage', a)
      await passes(cookies.mixed!, 'read', b)
      await blocked(cookies.mixed!, 'moderate', b)
      await blocked(cookies.mixed!, 'manage', b)
    })

    it('takes the highest of a server grant and an every-server grant', async () => {
      await passes(cookies.everywhere!, 'manage', a)
      await passes(cookies.everywhere!, 'read', b)
      await blocked(cookies.everywhere!, 'moderate', b)
      await blocked(cookies.everywhere!, 'manage', b)
    })
  })

  describe('member with no grants', () => {
    it('is denied every server and player route', async () => {
      await blocked(cookies.nobody!, 'read', a)
      await blocked(cookies.nobody!, 'moderate', a)
      await blocked(cookies.nobody!, 'manage', a)
      await denied(cookies.nobody!, 'GET', '/api/players')
    })

    it('still reaches the server list and the community', async () => {
      const servers = await call(app, cookies.nobody!, 'GET', '/api/servers')
      expect(servers.statusCode).toBe(200)
      expect(servers.json().items).toEqual([])
      const community = await call(
        app,
        cookies.nobody!,
        'GET',
        '/api/community'
      )
      expect(community.statusCode).toBe(200)
    })
  })

  describe('community routes', () => {
    it('lets only the owner create and delete servers', async () => {
      const body = {
        name: 'New',
        host: 'new.example.com',
        port: 27_015,
        password: 'rcon-secret',
      }
      await denied(admin, 'POST', '/api/servers', body)
      await denied(cookies.manager!, 'POST', '/api/servers', body)
      const created = await call(app, owner, 'POST', '/api/servers', body)
      expect(created.statusCode).toBe(201)
      const { id } = created.json()

      await denied(admin, 'DELETE', `/api/servers/${id}`)
      await denied(cookies.manager!, 'DELETE', `/api/servers/${id}`)
      const removed = await call(app, owner, 'DELETE', `/api/servers/${id}`)
      expect(removed.statusCode).toBe(200)
    })

    it('lets the owner and admin update a server, not a manager', async () => {
      const url = `/api/servers/${a}`
      await denied(cookies.manager!, 'PATCH', url, { name: 'Renamed' })
      for (const cookie of [owner, admin]) {
        const res = await call(app, cookie, 'PATCH', url, { name: 'Renamed' })
        expect(res.statusCode).toBe(200)
      }
    })

    it('lets only the owner shut a server down', async () => {
      const url = `/api/servers/${a}/shutdown`
      await denied(admin, 'POST', url)
      await denied(cookies.manager!, 'POST', url)
      const res = await call(app, owner, 'POST', url)
      expect(res.statusCode).toBe(409)
      expect(res.json().code).toBe('SERVER_OFFLINE')
    })

    it('lets an admin set in-game permissions, not a manager', async () => {
      const url = `/api/servers/${a}/admins`
      const body = { steamId: STEAM, permission: 'admin' }
      await denied(cookies.manager!, 'POST', url, body)
      await denied(cookies.manager!, 'DELETE', `${url}/${STEAM}`)
      const res = await call(app, admin, 'POST', url, body)
      expect(res.statusCode).toBe(409)
      expect(res.json().code).toBe('SERVER_OFFLINE')
    })

    it('lets only the owner update the community', async () => {
      await denied(admin, 'PATCH', '/api/community', { name: 'Renamed' })
      await denied(cookies.manager!, 'PATCH', '/api/community', {
        name: 'Renamed',
      })
      const res = await call(app, owner, 'PATCH', '/api/community', {
        name: 'Renamed',
      })
      expect(res.statusCode).toBe(200)
    })

    it('lets the owner and admin read schedules and webhooks', async () => {
      for (const url of ['/api/schedules', '/api/webhooks']) {
        await denied(cookies.manager!, 'GET', url)
        for (const cookie of [owner, admin]) {
          const res = await call(app, cookie, 'GET', url)
          expect(res.statusCode).toBe(200)
        }
      }
    })
  })

  describe('players', () => {
    it('lists for a member with any server role', async () => {
      for (const name of ['viewer', 'moderator', 'manager', 'mixed']) {
        const res = await call(app, cookies[name]!, 'GET', '/api/players')
        expect(res.statusCode).toBe(200)
      }
    })

    it('adds a watch only for a moderator on some server', async () => {
      const body = { steamId: STEAM, reason: 'test', serverIds: [a] }
      await denied(cookies.viewer!, 'POST', '/api/players/watched', body)
      await denied(cookies.nobody!, 'POST', '/api/players/watched', body)
      const res = await call(
        app,
        cookies.moderator!,
        'POST',
        '/api/players/watched',
        body
      )
      expect(res.statusCode).toBe(404)
      expect(res.json().code).toBe('PLAYER_NOT_FOUND')
    })
  })
})
