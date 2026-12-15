import { randomUUIDv7 } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { isDeepStrictEqual } from 'node:util'
import {
  and,
  auditLog,
  eq,
  organization,
  playerSnapshot,
  server,
} from '@ormod/database'
import type { FastifyInstance, HTTPMethods } from 'fastify'
import { RconError } from 'ormod-rcon'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  asMember,
  asUser,
  call,
  settle,
  startApp,
} from '../helpers/integration.js'
import type { StubRcon } from '../helpers/stub-rcon.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const STEAM = '76561198000000001'
const OTHER_STEAM = '76561198000000002'

interface Action {
  name: string
  method: HTTPMethods
  path: string
  body?: object
  audit: string
  cmd: string
  data?: object
  target?: string
}

const ACTIONS: Action[] = [
  {
    name: 'announce',
    method: 'POST',
    path: '/announcements',
    body: { message: 'restart soon' },
    audit: 'server.announce',
    cmd: 'announce',
    data: { message: 'restart soon' },
  },
  {
    name: 'time',
    method: 'POST',
    path: '/time',
    body: { time: 1200 },
    audit: 'server.set_time',
    cmd: 'settime',
    data: { time: 1200 },
  },
  {
    name: 'weather',
    method: 'POST',
    path: '/weather',
    body: { weather: 'clear' },
    audit: 'server.set_weather',
    cmd: 'setweather',
    data: { weather: 'clear' },
  },
  {
    name: 'loot respawn',
    method: 'POST',
    path: '/loot-respawn',
    audit: 'server.respawn_loot',
    cmd: 'forcerespawnloot',
  },
  {
    name: 'shutdown',
    method: 'POST',
    path: '/shutdown',
    audit: 'server.shutdown',
    cmd: 'shutdown',
  },
  {
    name: 'whitelist add',
    method: 'POST',
    path: '/whitelist',
    body: { steamId: STEAM },
    audit: 'whitelist.add',
    cmd: 'whitelist',
    data: { steamId: STEAM },
    target: STEAM,
  },
  {
    name: 'whitelist remove',
    method: 'DELETE',
    path: `/whitelist/${STEAM}`,
    audit: 'whitelist.remove',
    cmd: 'removewhitelist',
    data: { steamId: STEAM },
    target: STEAM,
  },
  {
    name: 'admin set',
    method: 'POST',
    path: '/admins',
    body: { steamId: STEAM, permission: 'operator' },
    audit: 'admin.set',
    cmd: 'setpermissions',
    data: { steamId: STEAM, permission: 'operator' },
    target: STEAM,
  },
  {
    name: 'admin remove',
    method: 'DELETE',
    path: `/admins/${STEAM}`,
    audit: 'admin.remove',
    cmd: 'removepermissions',
    data: { steamId: STEAM },
    target: STEAM,
  },
  {
    name: 'kick',
    method: 'POST',
    path: `/players/${STEAM}/kick`,
    body: { reason: 'afk' },
    audit: 'player.kick',
    cmd: 'kick',
    data: { steamId: STEAM, reason: 'afk' },
    target: STEAM,
  },
  {
    name: 'message',
    method: 'POST',
    path: `/players/${STEAM}/message`,
    body: { message: 'hello' },
    audit: 'player.message',
    cmd: 'privatemessage',
    data: { steamId: STEAM, message: 'hello' },
    target: STEAM,
  },
  {
    name: 'teleport to a position',
    method: 'POST',
    path: `/players/${STEAM}/teleport`,
    body: { to: { x: 1, y: 2, z: 3 } },
    audit: 'player.teleport',
    cmd: 'teleport',
    data: { steamId: STEAM, x: 1, y: 2, z: 3 },
    target: STEAM,
  },
  {
    name: 'teleport to a player',
    method: 'POST',
    path: `/players/${STEAM}/teleport`,
    body: { to: { steamId: OTHER_STEAM } },
    audit: 'player.teleport',
    cmd: 'teleport',
    data: { steamId: STEAM, target: OTHER_STEAM },
    target: STEAM,
  },
]

const READS: Omit<Action, 'audit'>[] = [
  {
    name: 'settings',
    method: 'GET',
    path: '/settings',
    cmd: 'getserversettings',
  },
  { name: 'whitelist', method: 'GET', path: '/whitelist', cmd: 'getwhitelist' },
  { name: 'admins', method: 'GET', path: '/admins', cmd: 'getadmins' },
  {
    name: 'player data',
    method: 'GET',
    path: `/players/${STEAM}/data`,
    cmd: 'playerdata',
  },
  {
    name: 'combat log',
    method: 'GET',
    path: `/players/${STEAM}/combat-log`,
    cmd: 'servercombatlog',
  },
  {
    name: 'inventory',
    method: 'GET',
    path: `/players/${STEAM}/inventory`,
    cmd: 'playerinv',
  },
  {
    name: 'party',
    method: 'GET',
    path: `/players/${STEAM}/party`,
    cmd: 'playerparty',
  },
]

const PLAYER_DATA = {
  steamId: STEAM,
  displayName: 'Rook',
  location: { x: 1, y: 2, z: 3 },
  health: 90,
  isDead: false,
  xp: 10,
  money: 20,
  temperature: 36,
  food: 50,
  maxFood: 100,
  water: 60,
  maxWater: 100,
  skills: ['mining'],
  blueprints: ['axe'],
}

describe('/api/servers/:serverId', () => {
  let app: FastifyInstance
  let owner = ''
  let admin = ''
  let member = ''
  let organizationId = ''
  let counter = 0
  const stubs = stubFactory()

  const create = async () => {
    counter += 1
    const res = await call(app, owner, 'POST', '/api/servers', {
      name: `Actions ${counter}`,
      host: `actions${counter}.example.com`,
      port: 27_015,
      password: 'rcon-secret',
    })
    expect(res.statusCode).toBe(201)
    const { id, host } = res.json() as { id: string; host: string }
    return { id, stub: stubs.latest(host)! }
  }

  const online = async (): Promise<{ id: string; stub: StubRcon }> => {
    const made = await create()
    made.stub.handlers.set('getplayers', () => {
      return { players: [] }
    })
    made.stub.handlers.set('getadmins', () => {
      return { admins: [] }
    })
    made.stub.becomeReady()
    await vi.waitFor(() => {
      expect(app.rcon.status(made.id).state).toBe('online')
    })
    await settle(app, made.stub)
    return made
  }

  // the connection also sends its own watchframes, serverinfo, getplayers and getbans
  const ownCommands = ['watchframes', 'serverinfo', 'getplayers', 'getbans']
  const testSent = (stub: StubRcon) => {
    return stub.sent.filter((c) => {
      return !ownCommands.includes(c.cmd)
    })
  }

  const sentByTests = (stub: StubRcon) => {
    return testSent(stub).length
  }

  const lastSent = (stub: StubRcon) => {
    return testSent(stub).at(-1)
  }

  const auditRows = (serverId: string, action: string) => {
    return app.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.serverId, serverId), eq(auditLog.action, action)))
  }

  const snapshots = (serverId: string) => {
    return app.db
      .select()
      .from(playerSnapshot)
      .where(eq(playerSnapshot.serverId, serverId))
  }

  beforeAll(async () => {
    app = (await startApp({}, { createRcon: stubs.createRcon })).app
    owner = await asUser(app, 'owner')
    admin = await asUser(app, 'admin')
    member = await asMember(app, 'member', [{ serverId: null, role: 'viewer' }])
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
  })

  afterAll(async () => {
    await app?.close()
  })

  describe('actions', () => {
    it.each(ACTIONS)(
      'runs $name with the exact command and audits it',
      async (action) => {
        const { id, stub } = await online()
        const res = await call(
          app,
          action.cmd === 'shutdown' ? owner : admin,
          action.method,
          `/api/servers/${id}${action.path}`,
          action.body
        )
        expect(res.statusCode).toBe(204)
        expect(
          stub.sent.filter((c) => {
            return c.cmd === action.cmd
          })
        ).toEqual([{ cmd: action.cmd, data: action.data }])

        await vi.waitFor(async () => {
          const [row] = await auditRows(id, action.audit)
          expect(row).toMatchObject({
            organizationId,
            actorType: 'user',
            channel: 'web',
            target: action.target ?? null,
          })
        })
      }
    )

    it('sends one command per setting that was sent', async () => {
      const { id, stub } = await online()
      const res = await call(app, admin, 'PUT', `/api/servers/${id}/settings`, {
        MaxPlayers: 20,
        PvP: true,
        Motd: 'hi',
      })
      expect(res.statusCode).toBe(204)
      expect(
        stub.sent.filter((c) => {
          return c.cmd === 'setserversetting'
        })
      ).toEqual([
        {
          cmd: 'setserversetting',
          data: { setting: 'MaxPlayers', value: '20' },
        },
        { cmd: 'setserversetting', data: { setting: 'PvP', value: 'true' } },
        { cmd: 'setserversetting', data: { setting: 'Motd', value: 'hi' } },
      ])
      await vi.waitFor(async () => {
        expect(await auditRows(id, 'server.update_settings')).toHaveLength(1)
      })
    })

    it('sends a kick without a reason and without a body', async () => {
      const { id, stub } = await online()
      const res = await call(
        app,
        admin,
        'POST',
        `/api/servers/${id}/players/${STEAM}/kick`
      )
      expect(res.statusCode).toBe(204)
      expect(lastSent(stub)).toEqual({
        cmd: 'kick',
        data: { steamId: STEAM, reason: undefined },
      })
    })

    it('rejects input the game would not understand', async () => {
      const { id, stub } = await online()
      const sentBefore = sentByTests(stub)
      const bad: [HTTPMethods, string, object?][] = [
        ['POST', `/${id}/players/Rook/kick`, {}],
        ['POST', `/${id}/whitelist`, { steamId: '123' }],
        ['POST', `/${id}/admins`, { steamId: STEAM, permission: 'god' }],
        ['POST', `/${id}/time`, { time: 2500 }],
        ['POST', `/${id}/time`, { time: 1275 }],
        ['POST', `/${id}/weather`, { weather: 'snow' }],
        ['PUT', `/${id}/settings`, {}],
        ['POST', `/${id}/players/${STEAM}/teleport`, { to: { x: 1 } }],
        ['POST', `/${id}/announcements`, { message: '' }],
        ['POST', `/${id}/announcements`, { message: 'a\0b' }],
        ['PUT', `/${id}/settings`, { 'a\0b': 1 }],
        ['PUT', `/${id}/settings`, { PvP: 'a\0b' }],
      ]
      for (const [method, path, body] of bad) {
        const res = await call(app, admin, method, `/api/servers${path}`, body)
        expect(res.statusCode, `${method} ${path}`).toBe(400)
      }
      expect(sentByTests(stub)).toBe(sentBefore)
    })

    it('lets only the owner shut a server down', async () => {
      const { id, stub } = await online()
      const res = await call(app, admin, 'POST', `/api/servers/${id}/shutdown`)
      expect(res.statusCode).toBe(403)
      expect(
        stub.sent.some((c) => {
          return c.cmd === 'shutdown'
        })
      ).toBe(false)
      const ok = await call(app, owner, 'POST', `/api/servers/${id}/shutdown`)
      expect(ok.statusCode).toBe(204)
    })

    it('lets only the owner set the server permission level', async () => {
      const { id, stub } = await online()
      const body = { steamId: STEAM, permission: 'server' }
      const denied = await call(
        app,
        admin,
        'POST',
        `/api/servers/${id}/admins`,
        body
      )
      expect(denied.statusCode).toBe(403)
      expect(denied.json().code).toBe('PERMISSION_DENIED')
      expect(
        stub.sent.some((c) => {
          return c.cmd === 'setpermissions'
        })
      ).toBe(false)

      const ok = await call(
        app,
        owner,
        'POST',
        `/api/servers/${id}/admins`,
        body
      )
      expect(ok.statusCode).toBe(204)
    })

    it('lets only the owner remove a server level admin', async () => {
      const { id, stub } = await online()
      stub.handlers.set('getadmins', () => {
        return {
          admins: [
            { steamId: STEAM, permission: 'server' },
            { steamId: OTHER_STEAM, permission: 'operator' },
          ],
        }
      })
      const removed = (steamId: string) => {
        return stub.sent.filter((c) => {
          return (
            c.cmd === 'removepermissions' &&
            (c.data as { steamId?: string } | undefined)?.steamId === steamId
          )
        })
      }

      const denied = await call(
        app,
        admin,
        'DELETE',
        `/api/servers/${id}/admins/${STEAM}`
      )
      expect(denied.statusCode).toBe(403)
      expect(denied.json().code).toBe('PERMISSION_DENIED')
      expect(removed(STEAM)).toHaveLength(0)

      const lower = await call(
        app,
        admin,
        'DELETE',
        `/api/servers/${id}/admins/${OTHER_STEAM}`
      )
      expect(lower.statusCode).toBe(204)
      expect(removed(OTHER_STEAM)).toHaveLength(1)

      const ok = await call(
        app,
        owner,
        'DELETE',
        `/api/servers/${id}/admins/${STEAM}`
      )
      expect(ok.statusCode).toBe(204)
      expect(removed(STEAM)).toHaveLength(1)
    })

    it('keeps a member from every action', async () => {
      const { id, stub } = await online()
      const sentBefore = sentByTests(stub)
      for (const action of ACTIONS) {
        const res = await call(
          app,
          member,
          action.method,
          `/api/servers/${id}${action.path}`,
          action.body
        )
        expect(res.statusCode, action.name).toBe(403)
      }
      expect(sentByTests(stub)).toBe(sentBefore)
    })
  })

  describe('reads', () => {
    it('returns what the game reports', async () => {
      const { id, stub } = await online()
      stub.handlers.set('getserversettings', () => {
        return { PvP: true, Slots: 20 }
      })
      stub.handlers.set('getwhitelist', () => {
        return { whitelist: [STEAM] }
      })
      stub.handlers.set('getadmins', () => {
        return {
          admins: [{ steamId: STEAM, permission: 'admin' }],
        }
      })

      const settings = await call(
        app,
        member,
        'GET',
        `/api/servers/${id}/settings`
      )
      expect(settings.json()).toEqual({ PvP: true, Slots: 20 })
      const whitelist = await call(
        app,
        member,
        'GET',
        `/api/servers/${id}/whitelist`
      )
      expect(whitelist.json()).toEqual({ whitelist: [STEAM] })
      const admins = await call(app, member, 'GET', `/api/servers/${id}/admins`)
      expect(admins.json()).toEqual({
        admins: [{ steamId: STEAM, permission: 'admin' }],
      })
    })

    it.each([
      { kind: 'playerdata', path: `/players/${STEAM}/data`, cmd: 'playerdata' },
      {
        kind: 'combatlog',
        path: `/players/${STEAM}/combat-log`,
        cmd: 'servercombatlog',
      },
      {
        kind: 'inventory',
        path: `/players/${STEAM}/inventory`,
        cmd: 'playerinv',
      },
      { kind: 'party', path: `/players/${STEAM}/party`, cmd: 'playerparty' },
    ])(
      'caches $kind and keeps a snapshot when the data changed',
      async (read) => {
        const { id, stub } = await online()
        let calls = 0
        const answers = {
          playerdata: () => {
            return { ...PLAYER_DATA, health: 90 - calls }
          },
          combatlog: () => {
            return { steamId: STEAM, lines: [`line ${calls}`] }
          },
          inventory: () => {
            return {
              steamId: STEAM,
              nodes: [
                {
                  entityId: calls,
                  itemId: 'axe',
                  parentId: 0,
                  slot: 1,
                  tags: [{ key: 'durability', value: '5' }],
                },
              ],
            }
          },
          party: () => {
            return {
              parties: [
                {
                  leaderSteamId: STEAM,
                  members: [{ steamId: STEAM, displayName: `Rook ${calls}` }],
                },
              ],
            }
          },
        }
        stub.handlers.set(read.cmd, () => {
          calls += 1
          return answers[read.kind as keyof typeof answers]()
        })
        const sends = () => {
          return stub.sent.filter((c) => {
            return c.cmd === read.cmd
          }).length
        }

        const miss = await call(
          app,
          member,
          'GET',
          `/api/servers/${id}${read.path}`
        )
        expect(miss.statusCode).toBe(200)
        expect(sends()).toBe(1)
        expect(lastSent(stub)).toEqual({
          cmd: read.cmd,
          data: { steamId: STEAM },
        })
        expect(await snapshots(id)).toHaveLength(1)
        expect(miss.json().fetchedAt).toEqual(expect.any(String))

        const hit = await call(
          app,
          member,
          'GET',
          `/api/servers/${id}${read.path}`
        )
        expect(hit.json()).toEqual(miss.json())
        expect(sends()).toBe(1)
        expect(await snapshots(id)).toHaveLength(1)

        const refreshed = await call(
          app,
          member,
          'GET',
          `/api/servers/${id}${read.path}?refresh=true`
        )
        expect(refreshed.statusCode).toBe(200)
        expect(sends()).toBe(2)
        expect(refreshed.json().data).not.toEqual(miss.json().data)
        expect(await snapshots(id)).toHaveLength(2)

        const after = await call(
          app,
          member,
          'GET',
          `/api/servers/${id}${read.path}`
        )
        expect(after.json()).toEqual(refreshed.json())
        expect(sends()).toBe(2)
        expect(await snapshots(id)).toHaveLength(2)

        const row = (await snapshots(id)).find((candidate) => {
          return isDeepStrictEqual(candidate.data, miss.json().data)
        })
        expect(row).toMatchObject({
          kind: read.kind,
          steamId: STEAM,
          data: miss.json().data,
        })
        expect(row?.requestedByUserId).toBeTruthy()
      }
    )

    it('keeps the cache per server and per player', async () => {
      const first = await online()
      const second = await online()
      for (const { stub } of [first, second]) {
        stub.handlers.set('playerdata', () => {
          return PLAYER_DATA
        })
      }
      await call(
        app,
        member,
        'GET',
        `/api/servers/${first.id}/players/${STEAM}/data`
      )
      await call(
        app,
        member,
        'GET',
        `/api/servers/${second.id}/players/${STEAM}/data`
      )
      await call(
        app,
        member,
        'GET',
        `/api/servers/${first.id}/players/${OTHER_STEAM}/data`
      )
      expect(
        first.stub.sent.filter((c) => {
          return c.cmd === 'playerdata'
        })
      ).toHaveLength(2)
      expect(
        second.stub.sent.filter((c) => {
          return c.cmd === 'playerdata'
        })
      ).toHaveLength(1)
    })
  })

  describe('failures', () => {
    const every = [...ACTIONS, ...READS]

    it.each(every)('answers 409 SERVER_OFFLINE for $name', async (action) => {
      const { id } = await create()
      const res = await call(
        app,
        owner,
        action.method,
        `/api/servers/${id}${action.path}`,
        (action as Action).body
      )
      expect(res.statusCode).toBe(409)
      expect(res.json().code).toBe('SERVER_OFFLINE')
    })

    it.each(every)(
      'answers 404 for $name on another community server',
      async (action) => {
        const [other] = await app.db
          .insert(organization)
          .values({
            id: randomUUIDv7(),
            name: 'Other',
            slug: `other-${randomUUIDv7()}`,
            createdAt: new Date(),
          })
          .returning({ id: organization.id })
        const id = randomUUIDv7()
        const [row] = await app.db
          .insert(server)
          .values({
            id,
            organizationId: other!.id,
            name: 'Theirs',
            host: `theirs-${id}.example.com`,
            port: 27_015,
            password: app.encrypter.encrypt('pw', id),
          })
          .returning()
        app.rcon.add(row!)
        stubs.latest(row!.host)!.becomeReady()
        await vi.waitFor(() => {
          expect(app.rcon.status(id).state).toBe('online')
        })

        const res = await call(
          app,
          owner,
          action.method,
          `/api/servers/${id}${action.path}`,
          (action as Action).body
        )
        expect(res.statusCode).toBe(404)
        expect(res.json().code).toBe('SERVER_NOT_FOUND')
        expect(
          stubs.latest(row!.host)!.sent.some((c) => {
            return c.cmd === action.cmd
          })
        ).toBe(false)
      }
    )

    it('answers 409 when the player is not online', async () => {
      const { id, stub } = await online()
      stub.handlers.set('kick', () => {
        throw new RconError('PLAYER_NOT_ONLINE', 'not online')
      })
      const res = await call(
        app,
        admin,
        'POST',
        `/api/servers/${id}/players/${STEAM}/kick`,
        {}
      )
      expect(res.statusCode).toBe(409)
      expect(res.json().code).toBe('PLAYER_NOT_ONLINE')
      expect(await auditRows(id, 'player.kick')).toHaveLength(0)
    })

    it('answers 502 when the game rejects a command', async () => {
      const { id, stub } = await online()
      stub.handlers.set('settime', () => {
        throw new RconError('INVALID_ARGS', 'bad time')
      })
      const res = await call(app, admin, 'POST', `/api/servers/${id}/time`, {
        time: 100,
      })
      expect(res.statusCode).toBe(502)
      expect(res.json().code).toBe('GAME_COMMAND_FAILED')
      expect(res.body).not.toContain('INVALID_ARGS')
      await sleep(100)
      expect(await auditRows(id, 'server.set_time')).toHaveLength(0)
    })
  })
})
