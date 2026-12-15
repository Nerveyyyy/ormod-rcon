import { randomUUIDv7 } from 'node:crypto'
import { auditLog, eq, organization, playerSnapshot } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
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

const STEAM = '76561198000000001'
const OTHER_STEAM = '76561198000000002'

const PLAYER_DATA = {
  steamId: STEAM,
  displayName: 'Rook',
  location: { x: 10, y: 4, z: -3 },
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

interface Item {
  id: string
  kind: string
  createdAt: string
  polled: boolean
  data: { health?: number }
}

interface Listed {
  items: Item[]
  nextCursor: string | null
}

describe('player snapshots', () => {
  let app: FastifyInstance
  let owner = ''
  let admin = ''
  let viewer = ''
  let organizationId = ''
  let counter = 0
  const stubs = stubFactory()

  const online = async (): Promise<{ id: string; stub: StubRcon }> => {
    counter += 1
    const res = await call(app, owner, 'POST', '/api/servers', {
      name: `Snapshots ${counter}`,
      host: `snapshots${counter}.example.com`,
      port: 27_015,
      password: 'rcon-secret',
    })
    const { id, host } = res.json() as { id: string; host: string }
    const stub = stubs.latest(host)!
    stub.becomeReady()
    await vi.waitFor(() => {
      expect(app.rcon.status(id).state).toBe('online')
    })
    await settle(app, stub)
    return { id, stub }
  }

  const rows = (serverId: string, kind: 'playerdata' | 'combatlog') => {
    return app.db
      .select()
      .from(playerSnapshot)
      .where(eq(playerSnapshot.serverId, serverId))
      .then((all) => {
        return all.filter((row) => {
          return row.kind === kind
        })
      })
  }

  beforeAll(async () => {
    app = (await startApp({}, { createRcon: stubs.createRcon })).app
    owner = await asUser(app, 'owner')
    admin = await asUser(app, 'admin')
    viewer = await asMember(app, 'viewer', [{ serverId: null, role: 'viewer' }])
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
  })

  afterAll(async () => {
    await app?.close()
  })

  describe('GET /players/:steamId/snapshots', () => {
    let serverId = ''
    const at = (minutes: number) => {
      return new Date(Date.UTC(2026, 0, 1, 12, minutes))
    }

    beforeAll(async () => {
      serverId = await insertServer(app, organizationId, 'History')
      await app.db.insert(playerSnapshot).values([
        ...[0, 1, 2].map((minutes) => {
          return {
            serverId,
            steamId: STEAM,
            kind: 'playerdata' as const,
            data: { ...PLAYER_DATA, health: 10 + minutes },
            createdAt: at(minutes),
          }
        }),
        {
          serverId,
          steamId: STEAM,
          kind: 'combatlog' as const,
          data: { steamId: STEAM, lines: ['3s\thit'] },
          polled: true,
          createdAt: at(5),
        },
        {
          serverId,
          steamId: OTHER_STEAM,
          kind: 'playerdata' as const,
          data: { ...PLAYER_DATA, steamId: OTHER_STEAM },
          createdAt: at(6),
        },
      ])
    })

    const list = (query: string, id = serverId, steamId = STEAM) => {
      return call(
        app,
        viewer,
        'GET',
        `/api/servers/${id}/players/${steamId}/snapshots?${query}`
      )
    }

    it('lists newest first, for one kind and one player', async () => {
      const res = await list('kind=data')
      expect(res.statusCode).toBe(200)
      const body = res.json() as Listed
      expect(
        body.items.map((item) => {
          return item.data.health
        })
      ).toEqual([12, 11, 10])
      expect(body.items[0]).toEqual({
        id: expect.any(String),
        kind: 'data',
        createdAt: at(2).toISOString(),
        polled: false,
        data: { ...PLAYER_DATA, health: 12 },
      })
      expect(body.nextCursor).toBeNull()
    })

    it('maps the url kind to the stored kind', async () => {
      const body = (await list('kind=combat-log')).json() as Listed
      expect(body.items).toHaveLength(1)
      expect(body.items[0]).toMatchObject({ kind: 'combat-log', polled: true })
      expect(((await list('kind=party')).json() as Listed).items).toEqual([])
    })

    it('sorts oldest first and follows the cursor', async () => {
      const first = (await list('kind=data&order=asc&limit=2')).json() as Listed
      expect(
        first.items.map((item) => {
          return item.data.health
        })
      ).toEqual([10, 11])
      expect(first.nextCursor).not.toBeNull()
      const second = (
        await list(`kind=data&order=asc&limit=2&cursor=${first.nextCursor}`)
      ).json() as Listed
      expect(
        second.items.map((item) => {
          return item.data.health
        })
      ).toEqual([12])
      expect(second.nextCursor).toBeNull()
    })

    it('rejects a missing or unknown kind', async () => {
      expect((await list('')).statusCode).toBe(400)
      expect((await list('kind=playerdata')).statusCode).toBe(400)
    })

    it('answers 404 for a server of another community', async () => {
      const otherOrg = randomUUIDv7()
      await app.db.insert(organization).values({
        id: otherOrg,
        name: otherOrg,
        slug: otherOrg,
        createdAt: new Date(),
      })
      const foreign = await insertServer(app, otherOrg)
      await app.db.insert(playerSnapshot).values({
        serverId: foreign,
        steamId: STEAM,
        kind: 'playerdata',
        data: PLAYER_DATA,
      })
      expect((await list('kind=data', foreign)).statusCode).toBe(404)
    })
  })

  describe('storing', () => {
    const read = (id: string, path: string, query = '') => {
      return call(
        app,
        viewer,
        'GET',
        `/api/servers/${id}/players/${STEAM}${path}${query}`
      )
    }

    it('adds a row on refresh only when the data changed', async () => {
      const { id, stub } = await online()
      let health = 90
      stub.handlers.set('playerdata', () => {
        return { ...PLAYER_DATA, health }
      })
      await read(id, '/data')
      expect(await rows(id, 'playerdata')).toHaveLength(1)

      await read(id, '/data', '?refresh=true')
      expect(await rows(id, 'playerdata')).toHaveLength(1)

      health = 80
      await read(id, '/data', '?refresh=true')
      expect(await rows(id, 'playerdata')).toHaveLength(2)
    })

    it('ignores the age of combat log lines and stores a new line', async () => {
      const { id, stub } = await online()
      let lines = ['5s\tPlayer hit by Wolf']
      stub.handlers.set('servercombatlog', () => {
        return { steamId: STEAM, lines }
      })
      await read(id, '/combat-log')
      expect(await rows(id, 'combatlog')).toHaveLength(1)

      lines = ['65s\tPlayer hit by Wolf']
      await read(id, '/combat-log', '?refresh=true')
      expect(await rows(id, 'combatlog')).toHaveLength(1)

      lines = ['3s\tPlayer hit by Bear', '70s\tPlayer hit by Wolf']
      await read(id, '/combat-log', '?refresh=true')
      expect(await rows(id, 'combatlog')).toHaveLength(2)
    })
  })

  describe('POST /players/:steamId/unstick', () => {
    it('reads the live position and teleports 2.5 above it', async () => {
      const { id, stub } = await online()
      stub.handlers.set('playerdata', () => {
        return PLAYER_DATA
      })
      const res = await call(
        app,
        admin,
        'POST',
        `/api/servers/${id}/players/${STEAM}/unstick`
      )
      expect(res.statusCode).toBe(204)
      expect(
        stub.sent.filter((c) => {
          return c.cmd === 'playerdata' || c.cmd === 'teleport'
        })
      ).toEqual([
        { cmd: 'playerdata', data: { steamId: STEAM } },
        { cmd: 'teleport', data: { steamId: STEAM, x: 10, y: 6.5, z: -3 } },
      ])
      await vi.waitFor(async () => {
        const audited = await app.db
          .select()
          .from(auditLog)
          .where(eq(auditLog.serverId, id))
        expect(audited).toEqual([
          expect.objectContaining({
            action: 'player.unstick',
            target: STEAM,
          }),
        ])
      })
    })

    it('refuses a viewer', async () => {
      const { id, stub } = await online()
      const res = await call(
        app,
        viewer,
        'POST',
        `/api/servers/${id}/players/${STEAM}/unstick`
      )
      expect(res.statusCode).toBe(403)
      expect(
        stub.sent.some((c) => {
          return c.cmd === 'teleport'
        })
      ).toBe(false)
    })
  })
})
