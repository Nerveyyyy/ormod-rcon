import { randomUUIDv7 } from 'node:crypto'
import {
  eq,
  organization,
  player,
  playerTeam,
  playerTeamMember,
  server,
} from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { asUser, call, settle, startApp } from '../helpers/integration.js'
import type { StubRcon } from '../helpers/stub-rcon.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const LEADER = '76561198000000001'
const ALEX = '76561198000000002'
const BO = '76561198000000003'
const CY = '76561198000000004'

interface Party {
  leaderSteamId: string
  members: { steamId: string; displayName: string }[]
}

interface Listed {
  items: {
    id: string
    teamId: string
    leaderSteamId: string
    joinedAt: string
    leftAt: string | null
    disbandedAt: string | null
    inferred: boolean
    members: { steamId: string; name: string; leftAt: string | null }[]
  }[]
  nextCursor: string | null
}

describe('player teams', () => {
  let app: FastifyInstance
  let owner = ''
  let organizationId = ''
  let counter = 0
  const stubs = stubFactory()

  const makeServer = async (
    parties: Party[] = []
  ): Promise<{ id: string; stub: StubRcon }> => {
    counter += 1
    const res = await call(app, owner, 'POST', '/api/servers', {
      name: `Teams ${counter}`,
      host: `teams${counter}.example.com`,
      port: 27_015,
      password: 'rcon-secret',
    })
    const { id, host } = res.json() as { id: string; host: string }
    const stub = stubs.latest(host)!
    stub.handlers.set('playerparty', () => {
      return { parties }
    })
    stub.becomeReady()
    await vi.waitFor(() => {
      expect(app.rcon.status(id).state).toBe('online')
    })
    await settle(app, stub)
    return { id, stub }
  }

  const ready = async (stub: StubRcon, parties: Party[]) => {
    stub.handlers.set('playerparty', () => {
      return { parties }
    })
    stub.becomeReady()
    await settle(app, stub)
  }

  const teams = (serverId: string) => {
    return app.db
      .select()
      .from(playerTeam)
      .where(eq(playerTeam.serverId, serverId))
      .orderBy(playerTeam.createdAt)
  }

  const members = async (serverId: string) => {
    const rows = await app.db
      .select({ member: playerTeamMember, leader: playerTeam.leaderSteamId })
      .from(playerTeamMember)
      .innerJoin(playerTeam, eq(playerTeam.id, playerTeamMember.teamId))
      .where(eq(playerTeam.serverId, serverId))
      .orderBy(playerTeamMember.joinedAt, playerTeamMember.steamId)
    return rows.map(({ member, leader }) => {
      return { ...member, leader }
    })
  }

  const send = (
    stub: StubRcon,
    name: 'team.create' | 'team.join' | 'team.leave',
    steamId: string,
    id: string,
    leaderSteamId = LEADER,
    timestamp?: string,
    frequency = ''
  ) => {
    stub.gameEvent({ name, steamId, leaderSteamId, frequency }, id, timestamp)
  }

  beforeAll(async () => {
    app = (await startApp({}, { createRcon: stubs.createRcon })).app
    owner = await asUser(app, 'owner')
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
  })

  afterAll(async () => {
    await app?.close()
  })

  describe('events', () => {
    it('opens a team on create, adds a joiner and closes them on leave', async () => {
      const { id, stub } = await makeServer()
      send(stub, 'team.create', LEADER, 'c1')
      send(stub, 'team.join', ALEX, 'j1')
      await settle(app, stub)
      expect(await teams(id)).toMatchObject([
        { eventId: 'c1', leaderSteamId: LEADER, disbandedAt: null },
      ])
      expect(await members(id)).toMatchObject([
        { steamId: LEADER, leftAt: null, inferred: false },
        { steamId: ALEX, leftAt: null, inferred: false },
      ])

      send(stub, 'team.leave', ALEX, 'l1')
      await settle(app, stub)
      const [leader, alex] = await members(id)
      expect(leader?.leftAt).toBeNull()
      expect(alex?.leftAt).toBeInstanceOf(Date)
      expect(alex?.inferred).toBe(false)
      expect((await teams(id))[0]?.disbandedAt).toBeNull()
    })

    it('keeps the radio frequency of each member and ignores an empty one', async () => {
      const { id, stub } = await makeServer()
      send(stub, 'team.create', LEADER, 'c1', LEADER, undefined, '101.5')
      send(stub, 'team.join', ALEX, 'j1', LEADER, undefined, '101.5')
      send(stub, 'team.join', BO, 'j2')
      await settle(app, stub)
      expect(await members(id)).toMatchObject([
        { steamId: LEADER, frequency: '101.5' },
        { steamId: ALEX, frequency: '101.5' },
        { steamId: BO, frequency: null },
      ])

      send(stub, 'team.leave', ALEX, 'l1', LEADER, undefined, '99.1')
      send(stub, 'team.leave', BO, 'l2')
      await settle(app, stub)
      const [, alex, bo] = await members(id)
      expect(alex).toMatchObject({ frequency: '99.1' })
      expect(alex?.leftAt).toBeInstanceOf(Date)
      expect(bo).toMatchObject({ frequency: null })
    })

    it('stores a team event from a game build without frequency', async () => {
      const { id, stub } = await makeServer()
      stub.gameEvent(
        { name: 'team.create', steamId: LEADER, leaderSteamId: LEADER },
        'c1'
      )
      stub.gameEvent(
        { name: 'team.join', steamId: ALEX, leaderSteamId: LEADER },
        'j1'
      )
      await settle(app, stub)
      expect(await members(id)).toMatchObject([
        { steamId: LEADER, frequency: null, leftAt: null },
        { steamId: ALEX, frequency: null, leftAt: null },
      ])
    })

    it('closes every member when the leader leaves', async () => {
      const { id, stub } = await makeServer()
      send(stub, 'team.create', LEADER, 'c1')
      send(stub, 'team.join', ALEX, 'j1')
      send(stub, 'team.join', BO, 'j2')
      send(stub, 'team.leave', LEADER, 'l1')
      await settle(app, stub)
      const [team] = await teams(id)
      expect(team?.disbandedAt).toBeInstanceOf(Date)
      const rows = await members(id)
      expect(rows).toHaveLength(3)
      for (const row of rows) {
        expect(row.leftAt).toBeInstanceOf(Date)
        expect(row.inferred).toBe(false)
      }
    })

    it('changes nothing for a repeated create id', async () => {
      const { id, stub } = await makeServer()
      send(stub, 'team.create', LEADER, 'c1')
      send(stub, 'team.create', LEADER, 'c1')
      send(stub, 'team.leave', LEADER, 'l1')
      send(stub, 'team.create', LEADER, 'c1')
      await settle(app, stub)
      expect(await teams(id)).toHaveLength(1)
      expect(await members(id)).toHaveLength(1)
      expect((await teams(id))[0]?.disbandedAt).toBeInstanceOf(Date)
    })

    it('writes nothing for a leave with no open row', async () => {
      const { id, stub } = await makeServer()
      send(stub, 'team.leave', ALEX, 'l1')
      send(stub, 'team.leave', LEADER, 'l2')
      await settle(app, stub)
      expect(await teams(id)).toEqual([])
      expect(await members(id)).toEqual([])
    })

    it('gives a second team when the same leader creates again', async () => {
      const { id, stub } = await makeServer()
      send(stub, 'team.create', LEADER, 'c1')
      send(stub, 'team.leave', LEADER, 'l1')
      send(stub, 'team.create', LEADER, 'c2')
      await settle(app, stub)
      const rows = await teams(id)
      expect(rows).toHaveLength(2)
      expect(rows[0]?.disbandedAt).toBeInstanceOf(Date)
      expect(rows[1]).toMatchObject({ eventId: 'c2', disbandedAt: null })
    })

    it('closes an open team as inferred when a new create arrives', async () => {
      const { id, stub } = await makeServer()
      send(stub, 'team.create', LEADER, 'c1')
      send(stub, 'team.create', LEADER, 'c2')
      await settle(app, stub)
      const rows = await teams(id)
      expect(rows[0]).toMatchObject({ inferred: true })
      expect(rows[0]?.disbandedAt).toBeInstanceOf(Date)
      expect(rows[1]?.disbandedAt).toBeNull()
    })
  })

  describe('reconcile on ready', () => {
    it('opens unknown teams, closes gone ones and leaves known rows alone', async () => {
      const { id, stub } = await makeServer()
      send(stub, 'team.create', LEADER, 'c1')
      send(stub, 'team.join', ALEX, 'j1')
      send(stub, 'team.create', CY, 'c2', CY)
      await settle(app, stub)
      const before = await members(id)

      await ready(stub, [
        {
          leaderSteamId: LEADER,
          members: [
            { steamId: LEADER, displayName: 'Lead' },
            { steamId: BO, displayName: 'Bo' },
          ],
        },
        {
          leaderSteamId: ALEX,
          members: [{ steamId: ALEX, displayName: 'Alex' }],
        },
      ])

      const rows = await teams(id)
      const byLeader = Object.fromEntries(
        rows.map((row) => {
          return [row.leaderSteamId, row]
        })
      )
      expect(byLeader[CY]?.disbandedAt).toBeInstanceOf(Date)
      expect(byLeader[CY]?.inferred).toBe(true)
      expect(byLeader[LEADER]).toMatchObject({
        eventId: 'c1',
        disbandedAt: null,
        inferred: false,
      })
      expect(byLeader[ALEX]).toMatchObject({
        eventId: null,
        disbandedAt: null,
        inferred: true,
      })

      const after = await members(id)
      const of = (steamId: string, leader: string) => {
        return after.find((row) => {
          return row.steamId === steamId && row.leader === leader
        })
      }
      const known = before.find((row) => {
        return row.steamId === LEADER
      })
      expect(of(LEADER, LEADER)).toEqual(known)
      expect(of(ALEX, LEADER)).toMatchObject({ inferred: true })
      expect(of(ALEX, LEADER)?.leftAt).toBeInstanceOf(Date)
      expect(of(CY, CY)).toMatchObject({ inferred: true })
      expect(of(CY, CY)?.leftAt).toBeInstanceOf(Date)
      expect(of(BO, LEADER)).toMatchObject({
        name: 'Bo',
        inferred: true,
        leftAt: null,
      })
      expect(of(ALEX, ALEX)).toMatchObject({
        name: 'Alex',
        inferred: true,
        leftAt: null,
      })
    })

    it('adds no second row for a join after a ready that listed the member', async () => {
      const { id, stub } = await makeServer([
        {
          leaderSteamId: LEADER,
          members: [
            { steamId: LEADER, displayName: 'Lead' },
            { steamId: ALEX, displayName: 'Alex' },
          ],
        },
      ])
      send(stub, 'team.join', ALEX, 'j1')
      await settle(app, stub)
      expect(await teams(id)).toHaveLength(1)
      expect(await members(id)).toHaveLength(2)
    })
  })

  describe('reconcile and a later create', () => {
    it('keeps the reconciled team for a create dated before it', async () => {
      const { id, stub } = await makeServer([
        {
          leaderSteamId: LEADER,
          members: [
            { steamId: LEADER, displayName: 'Lead' },
            { steamId: ALEX, displayName: 'Alex' },
          ],
        },
      ])
      const before = await teams(id)
      send(
        stub,
        'team.create',
        LEADER,
        'c1',
        LEADER,
        new Date(Date.now() - 60_000).toISOString()
      )
      await settle(app, stub)
      expect(await teams(id)).toEqual(before)
      expect(await members(id)).toMatchObject([
        { steamId: LEADER, leftAt: null, inferred: true },
        { steamId: ALEX, leftAt: null, inferred: true },
      ])
    })
  })

  describe('GET /players/:steamId/teams', () => {
    const at = (hour: number, minute = 0) => {
      return new Date(Date.UTC(2026, 0, 1, hour, minute))
    }
    let serverId = ''
    let ownTeamIds: string[] = []

    const list = (query = '', id = serverId) => {
      return call(
        app,
        owner,
        'GET',
        `/api/servers/${id}/players/${ALEX}/teams${query}`
      )
    }

    beforeAll(async () => {
      serverId = (await makeServer()).id
      const [first, second] = await app.db
        .insert(playerTeam)
        .values([
          {
            serverId,
            leaderSteamId: LEADER,
            createdAt: at(10),
            disbandedAt: at(11),
          },
          { serverId, leaderSteamId: BO, createdAt: at(11, 55) },
        ])
        .returning()
      ownTeamIds = [first!.id, second!.id]
      await app.db.insert(playerTeamMember).values([
        {
          teamId: first!.id,
          steamId: LEADER,
          joinedAt: at(10),
          leftAt: at(11),
        },
        {
          teamId: first!.id,
          steamId: ALEX,
          joinedAt: at(10, 5),
          leftAt: at(10, 30),
        },
        {
          teamId: first!.id,
          steamId: CY,
          joinedAt: at(10, 40),
          leftAt: at(11),
        },
        {
          teamId: first!.id,
          steamId: BO,
          joinedAt: at(9),
          leftAt: at(10, 2),
        },
        { teamId: second!.id, steamId: BO, joinedAt: at(11, 55), name: 'Bo' },
        { teamId: second!.id, steamId: ALEX, joinedAt: at(12) },
      ])
      await app.db.insert(player).values({
        organizationId,
        steamId: LEADER,
        name: 'Lead',
        firstSeenAt: at(0),
        lastSeenAt: at(0),
      })
    })

    it('lists the teams newest first with the members that overlapped', async () => {
      const res = await list()
      expect(res.statusCode).toBe(200)
      const body = res.json() as Listed
      expect(
        body.items.map((item) => {
          return item.teamId
        })
      ).toEqual([ownTeamIds[1], ownTeamIds[0]])
      expect(body.nextCursor).toBeNull()

      const [open, closed] = body.items
      expect(open).toMatchObject({
        leaderSteamId: BO,
        joinedAt: at(12).toISOString(),
        leftAt: null,
        disbandedAt: null,
        inferred: false,
      })
      expect(
        open?.members.map((member) => {
          return [member.steamId, member.name]
        })
      ).toEqual([
        [BO, 'Bo'],
        [ALEX, ALEX],
      ])
      expect(closed).toMatchObject({
        leaderSteamId: LEADER,
        leftAt: at(10, 30).toISOString(),
        disbandedAt: at(11).toISOString(),
      })
      expect(
        closed?.members.map((member) => {
          return [member.steamId, member.name]
        })
      ).toEqual([
        [LEADER, 'Lead'],
        [ALEX, ALEX],
      ])
    })

    it('does not list a member swapped in at the same reconcile', async () => {
      const lead = { steamId: LEADER, displayName: 'Lead' }
      const { id, stub } = await makeServer([
        {
          leaderSteamId: LEADER,
          members: [lead, { steamId: ALEX, displayName: 'Alex' }],
        },
      ])
      await ready(stub, [
        {
          leaderSteamId: LEADER,
          members: [lead, { steamId: BO, displayName: 'Bo' }],
        },
      ])
      const names = async (steamId: string) => {
        const res = await call(
          app,
          owner,
          'GET',
          `/api/servers/${id}/players/${steamId}/teams`
        )
        const [item] = (res.json() as Listed).items
        return item?.members
          .map((member) => {
            return member.steamId
          })
          .sort()
      }
      expect(await names(ALEX)).toEqual([LEADER, ALEX].sort())
      expect(await names(BO)).toEqual([LEADER, BO].sort())
    })

    it('follows the cursor', async () => {
      const first = (await list('?limit=1')).json() as Listed
      expect(first.items).toHaveLength(1)
      expect(first.nextCursor).not.toBeNull()
      const second = (
        await list(`?limit=1&cursor=${first.nextCursor}`)
      ).json() as Listed
      expect(second.items[0]?.teamId).toBe(ownTeamIds[0])
      expect(second.nextCursor).toBeNull()
    })

    it('answers 404 for a server of another community', async () => {
      const otherOrg = randomUUIDv7()
      await app.db.insert(organization).values({
        id: otherOrg,
        name: otherOrg,
        slug: otherOrg,
        createdAt: new Date(),
      })
      const foreign = randomUUIDv7()
      await app.db.insert(server).values({
        id: foreign,
        organizationId: otherOrg,
        name: 'Foreign',
        host: `${foreign}.example.com`,
        port: 27_015,
        password: app.encrypter.encrypt('secret', foreign),
        enabled: false,
      })
      expect((await list('', foreign)).statusCode).toBe(404)
    })
  })
})
