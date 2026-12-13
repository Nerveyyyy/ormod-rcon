import type { FastifyInstance, RouteOptions } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { ACTION_PERMISSIONS } from '../../src/routes/schedules/service.js'
import { buildApi } from '../helpers/build-api.js'

vi.mock('@ormod/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ormod/auth')>()
  const { fakeAuth } = await import('../helpers/fake-auth.js')
  return {
    ...actual,
    createAuth: () => {
      return fakeAuth()
    },
    findMembership: async (_db: unknown, userId: string) => {
      return ['owner', 'admin', 'member'].includes(userId)
        ? { organizationId: 'org', role: userId }
        : null
    },
  }
})

// every signed-in route, with the users the gate lets through
const TABLE: Record<string, string[]> = {
  'GET /api/servers': ['owner', 'admin', 'member'],
  'POST /api/servers': ['owner'],
  'GET /api/servers/:serverId': ['owner', 'admin', 'member'],
  'PATCH /api/servers/:serverId': ['owner', 'admin'],
  'DELETE /api/servers/:serverId': ['owner'],
  'POST /api/servers/:serverId/announcements': ['owner', 'admin'],
  'GET /api/servers/:serverId/settings': ['owner', 'admin', 'member'],
  'PUT /api/servers/:serverId/settings': ['owner', 'admin'],
  'POST /api/servers/:serverId/time': ['owner', 'admin'],
  'POST /api/servers/:serverId/weather': ['owner', 'admin'],
  'POST /api/servers/:serverId/loot-respawn': ['owner', 'admin'],
  'POST /api/servers/:serverId/shutdown': ['owner'],
  'GET /api/servers/:serverId/whitelist': ['owner', 'admin', 'member'],
  'POST /api/servers/:serverId/whitelist': ['owner', 'admin'],
  'DELETE /api/servers/:serverId/whitelist/:steamId': ['owner', 'admin'],
  'GET /api/servers/:serverId/admins': ['owner', 'admin', 'member'],
  'POST /api/servers/:serverId/admins': ['owner', 'admin'],
  'DELETE /api/servers/:serverId/admins/:steamId': ['owner', 'admin'],
  'POST /api/servers/:serverId/players/:steamId/kick': ['owner', 'admin'],
  'POST /api/servers/:serverId/players/:steamId/message': ['owner', 'admin'],
  'POST /api/servers/:serverId/players/:steamId/teleport': ['owner', 'admin'],
  'GET /api/servers/:serverId/players/:steamId/data': [
    'owner',
    'admin',
    'member',
  ],
  'GET /api/servers/:serverId/players/:steamId/combat-log': [
    'owner',
    'admin',
    'member',
  ],
  'GET /api/servers/:serverId/players/:steamId/inventory': [
    'owner',
    'admin',
    'member',
  ],
  'GET /api/servers/:serverId/players/:steamId/party': [
    'owner',
    'admin',
    'member',
  ],
  'GET /api/bans': ['owner', 'admin', 'member'],
  'POST /api/bans': ['owner', 'admin'],
  'GET /api/bans/:banId': ['owner', 'admin', 'member'],
  'POST /api/bans/:banId/lift': ['owner', 'admin'],
  'GET /api/servers/stream': ['owner', 'admin', 'member'],
  'GET /api/servers/:serverId/stream': ['owner', 'admin', 'member'],
  'GET /api/servers/:serverId/metrics': ['owner', 'admin', 'member'],
  'GET /api/webhooks': ['owner', 'admin'],
  'POST /api/webhooks': ['owner', 'admin'],
  'GET /api/webhooks/:webhookId': ['owner', 'admin'],
  'PATCH /api/webhooks/:webhookId': ['owner', 'admin'],
  'DELETE /api/webhooks/:webhookId': ['owner', 'admin'],
  'POST /api/webhooks/:webhookId/test': ['owner', 'admin'],
  'GET /api/schedules': ['owner', 'admin', 'member'],
  'GET /api/schedules/:scheduleId': ['owner', 'admin', 'member'],
  'POST /api/schedules': ['owner', 'admin'],
  'PATCH /api/schedules/:scheduleId': ['owner', 'admin'],
  'DELETE /api/schedules/:scheduleId': ['owner', 'admin'],
  'GET /api/players': ['owner', 'admin', 'member'],
  'GET /api/players/:steamId': ['owner', 'admin', 'member'],
  'GET /api/players/watched': ['owner', 'admin', 'member'],
  'POST /api/players/watched': ['owner', 'admin'],
  'PATCH /api/players/watched/:steamId': ['owner', 'admin'],
  'DELETE /api/players/watched/:steamId': ['owner', 'admin'],
  'GET /api/players/:steamId/notes': ['owner', 'admin', 'member'],
  'POST /api/players/:steamId/notes': ['owner', 'admin', 'member'],
  'PATCH /api/players/:steamId/notes/:noteId': ['owner', 'admin', 'member'],
  'DELETE /api/players/:steamId/notes/:noteId': ['owner', 'admin', 'member'],
  'GET /api/servers/:serverId/players': ['owner', 'admin', 'member'],
  'GET /api/servers/:serverId/logs/chat': ['owner', 'admin', 'member'],
  'GET /api/servers/:serverId/logs/deaths': ['owner', 'admin', 'member'],
  'GET /api/servers/:serverId/logs/alerts': ['owner', 'admin', 'member'],
  'GET /api/servers/:serverId/logs/game-audit': ['owner', 'admin', 'member'],
  'GET /api/servers/:serverId/logs/gaps': ['owner', 'admin', 'member'],
  'GET /api/servers/:serverId/logs/timeline': ['owner', 'admin', 'member'],
  'GET /api/audit': ['owner', 'admin', 'member'],
  'GET /api/community': ['owner', 'admin', 'member'],
  'PATCH /api/community': ['owner', 'admin'],
}

const routes = new Map<string, RouteOptions>()
let app: FastifyInstance

beforeAll(async () => {
  app = await buildApi({
    onRoute: (route) => {
      const url = route.url.replace(/(.)\/$/, '$1')
      for (const method of [route.method].flat()) {
        if (method !== 'HEAD') routes.set(`${method} ${url}`, route)
      }
    },
  })
})

afterAll(async () => {
  await app.close()
})

const call = (key: string, user?: string) => {
  const [method, url] = key.split(' ') as [string, string]
  return app.inject({
    method: method as 'GET',
    url: url.replace(/:\w+/g, 'x'),
    // stream routes answer 406 to a client that refuses event-stream, so an
    // allowed call ends instead of holding the request open
    headers: { accept: 'application/json', ...(user ? { cookie: user } : {}) },
  })
}

describe('route permissions', () => {
  it('has a row for every signed-in route and no stale rows', () => {
    const signedIn = [...routes]
      // the docs gate is covered in auth-gate.test.ts
      .filter(([key, route]) => {
        return !route.config?.public && !key.includes(' /api/docs')
      })
      .map(([key]) => {
        return key
      })
    expect(signedIn.sort()).toEqual(Object.keys(TABLE).sort())
  })

  for (const [key, allowed] of Object.entries(TABLE)) {
    it(`gates ${key}`, async () => {
      expect((await call(key)).statusCode).toBe(401)
      for (const user of ['owner', 'admin', 'member', 'nobody']) {
        const { statusCode } = await call(key, user)
        if (allowed.includes(user)) {
          expect([401, 403], user).not.toContain(statusCode)
        } else {
          expect(statusCode, user).toBe(403)
        }
      }
    })
  }
  it('asks a schedule action for what its route asks', () => {
    const SERVER = 'POST /api/servers/:serverId'
    const routeOf: Record<keyof typeof ACTION_PERMISSIONS, string> = {
      announce: `${SERVER}/announcements`,
      set_time: `${SERVER}/time`,
      set_weather: `${SERVER}/weather`,
      update_settings: 'PUT /api/servers/:serverId/settings',
      respawn_loot: `${SERVER}/loot-respawn`,
      shutdown: `${SERVER}/shutdown`,
      message_player: `${SERVER}/players/:steamId/message`,
      kick_player: `${SERVER}/players/:steamId/kick`,
      teleport_player: `${SERVER}/players/:steamId/teleport`,
      add_to_whitelist: `${SERVER}/whitelist`,
      remove_from_whitelist: 'DELETE /api/servers/:serverId/whitelist/:steamId',
      set_admin: `${SERVER}/admins`,
      remove_admin: 'DELETE /api/servers/:serverId/admins/:steamId',
    }
    for (const [action, key] of Object.entries(routeOf)) {
      expect(routes.get(key)?.config?.permissions, action).toEqual(
        ACTION_PERMISSIONS[action as keyof typeof routeOf]
      )
    }
  })
})
