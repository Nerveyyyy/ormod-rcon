import type { FastifyInstance, RouteOptions } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { ACTION_PERMISSIONS } from '#routes/schedules/service.js'
import { buildApi } from '../helpers/build-api.js'

vi.mock('@ormod/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ormod/auth')>()
  const { fakeAuth } = await import('../helpers/fake-auth.js')
  return {
    ...actual,
    createAuth: () => {
      return fakeAuth()
    },
    // the cookie names the user: owner and admin are community roles, the
    // rest are members, and viewer, moderator and manager hold that role on
    // every server
    findMembership: async (_db: unknown, userId: string) => {
      if (['owner', 'admin'].includes(userId)) {
        return { organizationId: 'org', role: userId }
      }
      return ['member', 'viewer', 'moderator', 'manager'].includes(userId)
        ? { organizationId: 'org', role: 'member' }
        : null
    },
    findGrants: async (_db: unknown, userId: string) => {
      if (['owner', 'admin'].includes(userId)) {
        return [{ serverId: null, role: 'manager' }]
      }
      return ['viewer', 'moderator', 'manager'].includes(userId)
        ? [{ serverId: null, role: userId }]
        : []
    },
  }
})

const SERVER_ROLES = ['viewer', 'moderator', 'manager']
const USERS = ['owner', 'admin', 'member', ...SERVER_ROLES, 'nobody']
const STAFF = ['owner', 'admin']
const MANAGE = [...STAFF, 'manager']
const MODERATE = [...MANAGE, 'moderator']
const READ = [...MODERATE, 'viewer']
const EVERYONE = [...READ, 'member']

// every signed-in route, with the users the gate lets through
const TABLE: Record<string, string[]> = {
  'GET /api/servers': EVERYONE,
  'POST /api/servers': ['owner'],
  'GET /api/servers/:serverId': READ,
  'PATCH /api/servers/:serverId': STAFF,
  'DELETE /api/servers/:serverId': ['owner'],
  'POST /api/servers/:serverId/announcements': MODERATE,
  'GET /api/servers/:serverId/settings': READ,
  'PUT /api/servers/:serverId/settings': MANAGE,
  'POST /api/servers/:serverId/time': MANAGE,
  'POST /api/servers/:serverId/weather': MANAGE,
  'POST /api/servers/:serverId/loot-respawn': MANAGE,
  'POST /api/servers/:serverId/shutdown': ['owner'],
  'GET /api/servers/:serverId/whitelist': READ,
  'POST /api/servers/:serverId/whitelist': MANAGE,
  'DELETE /api/servers/:serverId/whitelist/:steamId': MANAGE,
  'GET /api/servers/:serverId/admins': READ,
  'POST /api/servers/:serverId/admins': STAFF,
  'DELETE /api/servers/:serverId/admins/:steamId': STAFF,
  'POST /api/servers/:serverId/players/:steamId/kick': MODERATE,
  'POST /api/servers/:serverId/players/:steamId/message': MODERATE,
  'POST /api/servers/:serverId/players/:steamId/teleport': MODERATE,
  'POST /api/servers/:serverId/players/:steamId/unstick': MODERATE,
  'GET /api/servers/:serverId/players/:steamId/snapshots': READ,
  'GET /api/servers/:serverId/players/:steamId/data': READ,
  'GET /api/servers/:serverId/players/:steamId/inventory': READ,
  'GET /api/servers/:serverId/players/:steamId/teams': READ,
  'GET /api/players/:steamId/mutes': READ,
  'POST /api/players/:steamId/mutes': MODERATE,
  'POST /api/players/:steamId/mutes/lift': MODERATE,
  'GET /api/bans': READ,
  'POST /api/bans': MODERATE,
  'GET /api/bans/:banId': READ,
  'POST /api/bans/:banId/lift': MODERATE,
  'GET /api/servers/stream': EVERYONE,
  'GET /api/servers/:serverId/stream': READ,
  'GET /api/servers/:serverId/metrics': READ,
  'GET /api/servers/:serverId/movement': READ,
  'GET /api/servers/:serverId/bases': READ,
  'GET /api/maps': READ,
  'GET /api/maps/:seed/file': READ,
  'PUT /api/maps': ['owner'],
  'DELETE /api/maps/:seed': ['owner'],
  'GET /api/heat': READ,
  'GET /api/webhooks': STAFF,
  'POST /api/webhooks': STAFF,
  'GET /api/webhooks/:webhookId': STAFF,
  'PATCH /api/webhooks/:webhookId': STAFF,
  'DELETE /api/webhooks/:webhookId': STAFF,
  'POST /api/webhooks/:webhookId/test': STAFF,
  'GET /api/schedules': STAFF,
  'GET /api/schedules/:scheduleId': STAFF,
  'POST /api/schedules': STAFF,
  'PATCH /api/schedules/:scheduleId': STAFF,
  'DELETE /api/schedules/:scheduleId': STAFF,
  'GET /api/players': READ,
  'GET /api/players/:steamId': READ,
  'GET /api/players/count': READ,
  'GET /api/players/watched': READ,
  'GET /api/players/watched/:steamId': READ,
  'POST /api/players/watched': MODERATE,
  'PATCH /api/players/watched/:steamId': MODERATE,
  'DELETE /api/players/watched/:steamId': MODERATE,
  'GET /api/players/:steamId/bases': READ,
  'GET /api/players/:steamId/hits': READ,
  'GET /api/players/:steamId/notes': READ,
  'POST /api/players/:steamId/notes': READ,
  'PATCH /api/players/:steamId/notes/:noteId': READ,
  'DELETE /api/players/:steamId/notes/:noteId': READ,
  'GET /api/servers/:serverId/players': READ,
  'GET /api/servers/:serverId/logs/chat': READ,
  'GET /api/servers/:serverId/logs/deaths': READ,
  'GET /api/servers/:serverId/logs/alerts': READ,
  'GET /api/servers/:serverId/logs/game-audit': READ,
  'GET /api/servers/:serverId/logs/gaps': READ,
  'GET /api/servers/:serverId/logs/timeline': READ,
  'GET /api/audit': READ,
  'GET /api/community': EVERYONE,
  'PATCH /api/community': ['owner'],
  'GET /api/community/admins': STAFF,
  'PUT /api/community/admins/:steamId': STAFF,
  'DELETE /api/community/admins/:steamId': STAFF,
  'GET /api/members/second-factors': STAFF,
  'GET /api/members/:memberId/server-roles': STAFF,
  'PUT /api/members/:memberId/server-roles': STAFF,
  'POST /api/members/:memberId/require-password-change': STAFF,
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
    // an address per user, or the whole table runs into the rate limit
    remoteAddress: `10.0.0.${USERS.indexOf(user ?? '') + 2}`,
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
      for (const user of USERS) {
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
