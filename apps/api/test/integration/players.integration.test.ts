import { randomUUIDv7 } from 'node:crypto'
import {
  anticheatAlert,
  auditLog,
  ban,
  banServer,
  chatMessage,
  connectionGap,
  eq,
  gameAudit,
  inArray,
  ipInfo,
  organization,
  player,
  playerDeath,
  playerNote,
  playerSession,
  server,
  steamProfile,
} from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { loadFlagSettings } from '#lib/player-flags.js'
import {
  asMember,
  asUser,
  call,
  createAccount,
  insertServer,
  signIn,
  startApp,
  TEST_PASSWORD,
} from '../helpers/integration.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const ALEX = '76561198000000001'
const BO = '76561198000000002'
const CY = '76561198000000003'
const FOREIGN = '76561198000000009'
const LOCATION = { x: 1, y: 2, z: 3 }
const MINUTE = 60_000
const at = (minutes: number) => {
  return new Date(Date.now() - minutes * MINUTE)
}

describe('players, notes, logs and audit', () => {
  let app: FastifyInstance
  let organizationId = ''
  let otherOrganizationId = ''
  let serverA = ''
  let serverB = ''
  let foreignServer = ''
  let owner = ''
  let admin = ''
  let member = ''
  let ownerId = ''

  const steamIds = (body: { items: { steamId: string }[] }) => {
    return body.items.map((item) => {
      return item.steamId
    })
  }
  const flagsOf = async (steamId: string) => {
    return (await call(app, member, 'GET', `/api/players/${steamId}`)).json()
      .flags
  }

  const seen = (
    organization: string,
    steamId: string,
    name: string,
    firstSeenAt: Date,
    lastSeenAt: Date
  ) => {
    return app.db.insert(player).values({
      organizationId: organization,
      steamId,
      name,
      firstSeenAt,
      lastSeenAt,
    })
  }
  const session = (
    serverId: string,
    steamId: string,
    name: string,
    ip: string | null,
    joinedMinutesAgo: number,
    open = false,
    ownerSteamId: string | null = null
  ) => {
    return app.db.insert(playerSession).values({
      serverId,
      ownerSteamId,
      steamId,
      name,
      ip,
      joinedAt: at(joinedMinutesAgo),
      leftAt: open ? null : at(joinedMinutesAgo - 5),
    })
  }
  const alerts = (serverId: string, steamId: string, total: number) => {
    return app.db.insert(anticheatAlert).values(
      Array.from({ length: total }, (_, index) => {
        return {
          serverId,
          steamId,
          eventId: randomUUIDv7(),
          occurredAt: at(10 + index),
          violation: 'speed',
          ...LOCATION,
        }
      })
    )
  }

  beforeAll(async () => {
    app = (await startApp({}, { createRcon: stubFactory().createRcon })).app
    ownerId = await createAccount(app, {
      email: 'owner@example.com',
      password: TEST_PASSWORD,
      role: 'owner',
    })
    owner = (await signIn(app, 'owner@example.com', TEST_PASSWORD)).cookie
    admin = await asUser(app, 'admin')
    member = await asMember(app, 'member', [{ serverId: null, role: 'viewer' }])
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
    otherOrganizationId = randomUUIDv7()
    await app.db.insert(organization).values({
      id: otherOrganizationId,
      name: 'Other',
      slug: 'other',
      createdAt: new Date(),
    })
    serverA = await insertServer(app, organizationId, 'Players A')
    serverB = await insertServer(app, organizationId, 'Players B')
    foreignServer = await insertServer(app, otherOrganizationId, 'Players C')

    await seen(organizationId, ALEX, 'Alex', at(500), at(1))
    await seen(organizationId, BO, 'Bo', at(400), at(50))
    await seen(organizationId, CY, 'Cy', at(300), at(80))
    await seen(otherOrganizationId, FOREIGN, 'Alex', at(300), at(80))
    await session(serverA, ALEX, 'OldAlex', '2.2.2.2', 500)
    await session(serverA, ALEX, 'Alex', '1.1.1.1', 100, false, BO)
    await session(serverB, ALEX, 'Alex', '1.1.1.1', 1, true)
    await session(serverA, BO, 'Bo', '3.3.3.3', 50)
    await session(serverA, CY, 'Cy', '4.4.4.4', 80)
    await session(foreignServer, FOREIGN, 'Alex', '9.9.9.9', 80)
    await app.db.insert(ipInfo).values([
      {
        ip: '4.4.4.4',
        proxy: true,
        hosting: false,
        country: 'Sweden',
        raw: {},
        expiresAt: at(-60),
      },
      { ip: '1.1.1.1', country: 'Norway', raw: {}, expiresAt: at(-60) },
    ])
    await app.db.insert(steamProfile).values({
      steamId: ALEX,
      profileVisibility: 'private',
      raw: {},
      expiresAt: at(-60),
    })
    await alerts(serverA, BO, 3)
  })

  afterAll(async () => {
    await app?.close()
  })

  describe('search', () => {
    it('rejects a NUL in the search text', async () => {
      const res = await call(app, member, 'GET', '/api/players?q=a%00b')
      expect(res.statusCode).toBe(400)
    })

    it('matches the current name, a past name, a SteamID prefix and an IP', async () => {
      expect(
        steamIds((await call(app, member, 'GET', '/api/players?q=ale')).json())
      ).toEqual([ALEX])
      expect(
        steamIds(
          (await call(app, member, 'GET', '/api/players?q=oldal')).json()
        )
      ).toEqual([ALEX])
      expect(
        steamIds(
          (
            await call(app, member, 'GET', '/api/players?q=7656119800000000')
          ).json()
        )
      ).toEqual(expect.arrayContaining([ALEX, BO, CY]))
      expect(
        steamIds(
          (await call(app, member, 'GET', `/api/players?q=${CY}`)).json()
        )
      ).toEqual([CY])
      expect(
        steamIds(
          (await call(app, member, 'GET', '/api/players?q=3.3.3.3')).json()
        )
      ).toEqual([BO])
      expect(
        (await call(app, member, 'GET', '/api/players?q=3.3.3')).json().items
      ).toEqual([])
    })

    it("never shows another community's players", async () => {
      const all = await call(app, member, 'GET', '/api/players?limit=100')
      expect(steamIds(all.json())).not.toContain(FOREIGN)
      expect(
        (await call(app, member, 'GET', `/api/players?q=${FOREIGN}`)).json()
          .items
      ).toEqual([])
      expect(
        (await call(app, member, 'GET', '/api/players?q=9.9.9.9')).json().items
      ).toEqual([])
    })

    it("counts the community's players and no other", async () => {
      const res = await call(app, member, 'GET', '/api/players/count')
      expect(res.json()).toEqual({ count: 3 })
    })

    it('reports online and flags on each row', async () => {
      const res = await call(app, member, 'GET', '/api/players?limit=100')
      const body = res.json()
      const row = (id: string) => {
        return body.items.find((item: { steamId: string }) => {
          return item.steamId === id
        })
      }
      expect(row(ALEX)).toMatchObject({
        name: 'Alex',
        online: true,
        onlineServerIds: [serverB],
        flags: ['private_profile'],
      })
      expect(row(BO)).toMatchObject({
        online: false,
        onlineServerIds: [],
        flags: ['anticheat'],
      })
      expect(row(CY)).toMatchObject({ online: false, flags: ['vpn'] })
    })

    it('hides open sessions on servers the caller cannot read', async () => {
      const onlyA = await asMember(app, 'only-a', [
        { serverId: serverA, role: 'viewer' },
      ])
      const list = await call(app, onlyA, 'GET', '/api/players?limit=100')
      const alex = list.json().items.find((item: { steamId: string }) => {
        return item.steamId === ALEX
      })
      expect(alex).toMatchObject({ online: false, onlineServerIds: [] })
      const profile = await call(app, onlyA, 'GET', `/api/players/${ALEX}`)
      expect(profile.json()).toMatchObject({
        online: false,
        onlineServerIds: [],
      })
      const filtered = await call(app, onlyA, 'GET', '/api/players?online=true')
      expect(steamIds(filtered.json())).toEqual([])
      const owned = await call(app, owner, 'GET', `/api/players/${ALEX}`)
      expect(owned.json()).toMatchObject({
        online: true,
        onlineServerIds: [serverB],
      })
    })

    it('pages through the results', async () => {
      const first = await call(
        app,
        member,
        'GET',
        '/api/players?sort=name&order=asc&limit=2'
      )
      expect(steamIds(first.json())).toEqual([ALEX, BO])
      const second = await call(
        app,
        member,
        'GET',
        `/api/players?sort=name&order=asc&limit=2&cursor=${first.json().nextCursor}`
      )
      expect(steamIds(second.json())).toEqual([CY])
      expect(second.json().nextCursor).toBeNull()
    })
  })

  describe('profile', () => {
    it('collects what the community knows about a player', async () => {
      await app.db.insert(chatMessage).values({
        serverId: serverA,
        eventId: randomUUIDv7(),
        occurredAt: at(90),
        steamId: ALEX,
        name: 'Alex',
        channel: 'global',
        message: 'hi',
      })
      await app.db.insert(playerDeath).values([
        {
          serverId: serverA,
          eventId: randomUUIDv7(),
          occurredAt: at(60),
          steamId: BO,
          killerSteamId: ALEX,
          cause: 'gunshot',
          ...LOCATION,
        },
        {
          serverId: serverA,
          eventId: randomUUIDv7(),
          occurredAt: at(59),
          steamId: ALEX,
          cause: 'fall',
          ...LOCATION,
        },
      ])
      const active = randomUUIDv7()
      await app.db.insert(ban).values([
        {
          id: active,
          organizationId,
          type: 'player',
          steamId: ALEX,
          reason: 'cheating',
          scope: 'servers',
          source: 'panel',
        },
        {
          organizationId,
          type: 'player',
          steamId: ALEX,
          reason: 'old',
          scope: 'all',
          source: 'panel',
          liftedAt: at(5),
        },
        {
          organizationId,
          type: 'player',
          steamId: ALEX,
          reason: 'everywhere',
          scope: 'all',
          source: 'game',
        },
      ])
      const row = {
        banId: active,
        steamId: ALEX,
        reason: 'cheating',
        source: 'panel' as const,
      }
      await app.db.insert(banServer).values([
        { ...row, serverId: serverA, bannedAt: at(20) },
        { ...row, serverId: serverB, bannedAt: at(10), liftedAt: at(9) },
      ])

      const res = await call(app, member, 'GET', `/api/players/${ALEX}`)
      const body = res.json()
      expect(res.statusCode).toBe(200)
      expect(body).toMatchObject({
        steamId: ALEX,
        name: 'Alex',
        online: true,
        flags: ['private_profile'],
        counts: {
          sessions: 3,
          kills: 1,
          deaths: 1,
          chatMessages: 1,
          anticheatAlerts: 0,
        },
        steamProfile: { profileVisibility: 'private' },
      })
      expect(body.sessions).toHaveLength(3)
      expect(
        body.sessions.map((s: { ownerSteamId: string | null }) => {
          return s.ownerSteamId
        })
      ).toEqual([null, BO, null])
      expect(body.sessions[0]).toMatchObject({
        serverId: serverB,
        leftAt: null,
      })
      expect(body.sessions[0].serverName).toMatch(/^Players/)
      expect(
        body.names
          .map((n: { name: string }) => {
            return n.name
          })
          .sort()
      ).toEqual(['Alex', 'OldAlex'])
      expect(body.ips).toHaveLength(2)
      expect(
        body.ips.find((i: { ip: string }) => {
          return i.ip === '1.1.1.1'
        }).info
      ).toMatchObject({ country: 'Norway' })
      expect(
        body.ips.find((i: { ip: string }) => {
          return i.ip === '2.2.2.2'
        }).info
      ).toBeNull()
      expect(body.steamProfile).toEqual({
        accountCreatedAt: null,
        profileVisibility: 'private',
        vacBanned: null,
        vacBanCount: null,
        gameBanCount: null,
        communityBanned: null,
        economyBan: null,
        lastBanAt: null,
      })
      expect(
        body.ips.find((i: { ip: string }) => {
          return i.ip === '1.1.1.1'
        }).info
      ).toEqual({
        country: 'Norway',
        countryCode: null,
        region: null,
        city: null,
        isp: null,
        org: null,
        asn: null,
        proxy: null,
        hosting: null,
        mobile: null,
      })
      expect(body.bans).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: active,
            reason: 'cheating',
            servers: [
              { serverId: serverA, status: 'active' },
              { serverId: serverB, status: 'lifted' },
            ],
          }),
          expect.objectContaining({ reason: 'everywhere', servers: [] }),
        ])
      )
      expect(body.bans).toHaveLength(2)
    })

    it('answers 404 for a player this community never saw', async () => {
      const unseen = await call(
        app,
        member,
        'GET',
        '/api/players/76561198000000077'
      )
      expect(unseen.statusCode).toBe(404)
      expect(unseen.json().code).toBe('PLAYER_NOT_FOUND')
      expect(
        (await call(app, member, 'GET', `/api/players/${FOREIGN}`)).statusCode
      ).toBe(404)
    })

    it('rejects a malformed SteamID', async () => {
      expect(
        (await call(app, member, 'GET', '/api/players/not-a-steam-id'))
          .statusCode
      ).toBe(400)
    })
  })

  describe('notes', () => {
    it('rejects a NUL in the note body', async () => {
      const res = await call(app, member, 'POST', `/api/players/${BO}/notes`, {
        body: 'a\0b',
      })
      expect(res.statusCode).toBe(400)
    })

    const post = async (cookie: string, body = 'a note') => {
      const res = await call(app, cookie, 'POST', `/api/players/${BO}/notes`, {
        body,
      })
      expect(res.statusCode).toBe(201)
      return `/api/players/${BO}/notes/${res.json().id}`
    }

    it('lets every role write a note', async () => {
      const created = await call(
        app,
        member,
        'POST',
        `/api/players/${BO}/notes`,
        {
          body: '  watch this one  ',
        }
      )
      expect(created.statusCode).toBe(201)
      expect(created.json()).toMatchObject({
        steamId: BO,
        body: 'watch this one',
        author: { name: 'member' },
      })
      await post(admin)
      await post(owner)
    })

    it('lets only the author edit a note, owners included', async () => {
      const url = await post(member, 'first')
      for (const cookie of [admin, owner]) {
        const res = await call(app, cookie, 'PATCH', url, { body: 'mine now' })
        expect(res.statusCode).toBe(403)
        expect(res.json().code).toBe('NOTE_NOT_YOURS')
      }
      const edited = await call(app, member, 'PATCH', url, { body: 'cleared' })
      expect(edited.statusCode).toBe(200)
      expect(edited.json().body).toBe('cleared')

      const ownerUrl = await post(owner)
      const res = await call(app, admin, 'PATCH', ownerUrl, { body: 'x' })
      expect(res.statusCode).toBe(403)
      const ownerEdit = await call(app, owner, 'PATCH', ownerUrl, { body: 'y' })
      expect(ownerEdit.statusCode).toBe(200)
    })

    it('lets the author delete their own note and nobody else but moderators', async () => {
      const url = await post(member)
      const missing = await call(app, member, 'DELETE', `${url}x`)
      expect(missing.statusCode).toBe(404)
      expect(missing.json().code).toBe('NOTE_NOT_FOUND')

      expect((await call(app, member, 'DELETE', url)).statusCode).toBe(204)
      const gone = await call(app, member, 'DELETE', url)
      expect(gone.statusCode).toBe(404)
      expect(gone.json().code).toBe('NOTE_NOT_FOUND')

      const adminUrl = await post(admin)
      const denied = await call(app, member, 'DELETE', adminUrl)
      expect(denied.statusCode).toBe(403)
      expect(denied.json().code).toBe('NOTE_NOT_YOURS')
      expect((await call(app, owner, 'DELETE', adminUrl)).statusCode).toBe(204)

      const memberUrl = await post(member)
      expect((await call(app, admin, 'DELETE', memberUrl)).statusCode).toBe(204)
      const ownerUrl = await post(owner)
      expect((await call(app, admin, 'DELETE', ownerUrl)).statusCode).toBe(204)
    })

    it('lets owners and admins delete a note whose author is gone', async () => {
      const insert = async () => {
        const [row] = await app.db
          .insert(playerNote)
          .values({
            organizationId,
            steamId: BO,
            authorUserId: null,
            body: 'x',
          })
          .returning({ id: playerNote.id })
        return `/api/players/${BO}/notes/${row!.id}`
      }
      const orphan = await insert()
      const listed = await call(app, member, 'GET', `/api/players/${BO}/notes`)
      expect(
        listed.json().items.find((item: { id: string }) => {
          return orphan.endsWith(item.id)
        }).author
      ).toBeNull()
      expect((await call(app, member, 'DELETE', orphan)).statusCode).toBe(403)
      expect((await call(app, admin, 'DELETE', orphan)).statusCode).toBe(204)
      expect(
        (await call(app, owner, 'DELETE', await insert())).statusCode
      ).toBe(204)
    })

    it('rejects an empty or oversized body and an unseen player', async () => {
      expect(
        (
          await call(app, member, 'POST', `/api/players/${BO}/notes`, {
            body: '   ',
          })
        ).statusCode
      ).toBe(400)
      expect(
        (
          await call(app, member, 'POST', `/api/players/${BO}/notes`, {
            body: 'x'.repeat(2001),
          })
        ).statusCode
      ).toBe(400)
      const unseen = await call(
        app,
        member,
        'POST',
        '/api/players/76561198000000077/notes',
        { body: 'hello' }
      )
      expect(unseen.statusCode).toBe(404)
      expect(unseen.json().code).toBe('PLAYER_NOT_FOUND')
    })

    it('audits note changes against the player', async () => {
      const rows = await call(
        app,
        owner,
        'GET',
        `/api/audit?action=note.create`
      )
      expect(rows.json().items).toContainEqual(
        expect.objectContaining({
          action: 'note.create',
          targetLabel: BO,
          actorLabel: 'member',
        })
      )
    })
  })

  describe('online players', () => {
    it('lists open sessions on the server', async () => {
      const res = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverB}/players`
      )
      const body = res.json()
      expect(res.statusCode).toBe(200)
      expect(body.items).toEqual([
        expect.objectContaining({ steamId: ALEX, name: 'Alex', ip: '1.1.1.1' }),
      ])
      expect(
        (
          await call(app, member, 'GET', `/api/servers/${serverA}/players`)
        ).json().items
      ).toEqual([])
    })

    it('shows the last public address instead of a private one, or none', async () => {
      const gateway = await insertServer(app, organizationId, 'Gateway')
      const [known, unknown] = ['76561198000000071', '76561198000000072']
      await seen(organizationId, known, 'Known', at(60), at(1))
      await session(serverA, known, 'Known', '7.7.7.7', 60)
      await session(foreignServer, unknown, 'Unknown', '7.7.7.8', 60)
      await session(gateway, known, 'Known', '172.18.0.1', 1, true)
      await session(gateway, unknown, 'Unknown', '172.18.0.1', 1, true)

      const { items } = (
        await call(app, member, 'GET', `/api/servers/${gateway}/players`)
      ).json()
      expect(items).toMatchObject([
        { steamId: known, ip: '7.7.7.7' },
        { steamId: unknown, ip: null },
      ])
      const profile = (
        await call(app, member, 'GET', `/api/players/${known}`)
      ).json()
      expect(profile.ips).toMatchObject([{ ip: '7.7.7.7' }])
      expect(profile.sessions).toMatchObject([{ ip: null }, { ip: '7.7.7.7' }])
      await app.db.delete(server).where(eq(server.id, gateway))
      await app.db.delete(player).where(eq(player.steamId, known))
      await app.db
        .delete(playerSession)
        .where(inArray(playerSession.steamId, [known, unknown]))
    })

    it("answers 404 for another community's server", async () => {
      const res = await call(
        app,
        member,
        'GET',
        `/api/servers/${foreignServer}/players`
      )
      expect(res.statusCode).toBe(404)
      expect(res.json().code).toBe('SERVER_NOT_FOUND')
    })
  })

  describe('logs', () => {
    it('rejects a NUL in the chat search', async () => {
      const res = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverB}/logs/chat?q=a%00b`
      )
      expect(res.statusCode).toBe(400)
    })

    const chat = (message: string, minutesAgo: number, steamId = CY) => {
      return app.db.insert(chatMessage).values({
        serverId: serverB,
        eventId: randomUUIDv7(),
        occurredAt: at(minutesAgo),
        steamId,
        name: 'Cy',
        channel: 'global',
        message,
      })
    }

    it('pages chat newest first and searches a substring', async () => {
      await chat('hello there', 30)
      await chat('100% sure', 20)
      await chat('hello again', 10)

      const first = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverB}/logs/chat?limit=2`
      )
      expect(
        first.json().items.map((m: { message: string }) => {
          return m.message
        })
      ).toEqual(['hello again', '100% sure'])
      const second = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverB}/logs/chat?limit=2&cursor=${first.json().nextCursor}`
      )
      expect(
        second.json().items.map((m: { message: string }) => {
          return m.message
        })
      ).toEqual(['hello there'])
      expect(second.json().nextCursor).toBeNull()

      const hits = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverB}/logs/chat?q=ELL`
      )
      expect(hits.json().items).toHaveLength(2)
      const literal = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverB}/logs/chat?q=%25`
      )
      expect(
        literal.json().items.map((m: { message: string }) => {
          return m.message
        })
      ).toEqual(['100% sure'])
    })

    it('filters chat by player', async () => {
      const quiet = await insertServer(app, organizationId, 'Chat filter')
      for (const [steamId, message] of [
        [ALEX, 'one'],
        [CY, 'two'],
        [ALEX, 'three'],
      ]) {
        await app.db.insert(chatMessage).values({
          serverId: quiet,
          eventId: randomUUIDv7(),
          occurredAt: new Date(),
          steamId: steamId!,
          name: 'x',
          channel: 'global',
          message: message!,
        })
      }
      const res = await call(
        app,
        member,
        'GET',
        `/api/servers/${quiet}/logs/chat?steamId=${ALEX}`
      )
      expect(
        res
          .json()
          .items.map((m: { message: string }) => {
            return m.message
          })
          .sort()
      ).toEqual(['one', 'three'])
      const bad = await call(
        app,
        member,
        'GET',
        `/api/servers/${quiet}/logs/chat?steamId=nope`
      )
      expect(bad.statusCode).toBe(400)
    })

    it('lists deaths and alerts, filtered by player', async () => {
      const deaths = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverA}/logs/deaths`
      )
      expect(
        deaths.json().items.map((d: { cause: string }) => {
          return d.cause
        })
      ).toEqual(['fall', 'gunshot'])
      const victim = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverA}/logs/deaths?steamId=${BO}`
      )
      expect(victim.json().items).toHaveLength(1)
      const killer = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverA}/logs/deaths?steamId=${ALEX}`
      )
      expect(killer.json().items).toHaveLength(2)
      expect(victim.json().items[0].name).toBe('Bo')

      const all = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverA}/logs/alerts`
      )
      expect(all.json().items).toHaveLength(3)
      expect(all.json().items[0].name).toBe('Bo')
      const page = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverA}/logs/alerts?limit=2`
      )
      expect(page.json().items).toHaveLength(2)
      expect(page.json().nextCursor).not.toBeNull()
      expect(
        (
          await call(
            app,
            member,
            'GET',
            `/api/servers/${serverA}/logs/alerts?steamId=${ALEX}`
          )
        ).json().items
      ).toEqual([])
    })

    it('lists game audit rows by kind', async () => {
      await app.db.insert(gameAudit).values([
        { serverId: serverA, occurredAt: at(40), steamId: BO, kind: 'kick' },
        { serverId: serverA, occurredAt: at(39), steamId: BO, kind: 'ban' },
      ])
      const all = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverA}/logs/game-audit`
      )
      expect(
        all.json().items.map((a: { kind: string }) => {
          return a.kind
        })
      ).toEqual(['ban', 'kick'])
      const kicks = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverA}/logs/game-audit?kind=kick`
      )
      expect(kicks.json().items).toHaveLength(1)
      const byPlayer = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverA}/logs/game-audit?steamId=${BO}`
      )
      expect(byPlayer.json().items).toHaveLength(2)
      const none = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverA}/logs/game-audit?steamId=${ALEX}`
      )
      expect(none.json().items).toEqual([])
      expect(
        (
          await call(
            app,
            member,
            'GET',
            `/api/servers/${serverA}/logs/game-audit?kind=bogus`
          )
        ).statusCode
      ).toBe(400)
    })

    it('lists connection gaps newest first', async () => {
      await app.db.insert(connectionGap).values([
        {
          serverId: serverA,
          startedAt: at(200),
          endedAt: at(190),
          cause: 'socket_drop',
        },
        { serverId: serverA, startedAt: at(100), cause: 'shutdown_event' },
      ])
      const res = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverA}/logs/gaps`
      )
      const body = res.json()
      expect(
        body.items.map((g: { cause: string }) => {
          return g.cause
        })
      ).toEqual(['shutdown_event', 'socket_drop'])
      expect(body.items[0].endedAt).toBeNull()
    })

    it('merges every kind into one timeline in time order', async () => {
      const res = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverA}/logs/timeline?limit=100`
      )
      const body = res.json()
      const kinds = new Set(
        body.items.map((e: { kind: string }) => {
          return e.kind
        })
      )
      expect(kinds).toEqual(
        new Set(['chat', 'death', 'anticheat', 'audit', 'join'])
      )
      const times = body.items.map((e: { occurredAt: string }) => {
        return e.occurredAt
      })
      expect(times).toEqual([...times].sort().reverse())

      const player = await call(
        app,
        member,
        'GET',
        `/api/servers/${serverA}/logs/timeline?steamId=${BO}&limit=100`
      )
      expect(
        player.json().items.every((e: { steamId: string }) => {
          return e.steamId === BO
        })
      ).toBe(true)
      expect(player.json().items.length).toBeGreaterThan(0)
    })

    it("answers 404 for another community's server on every log", async () => {
      for (const log of [
        'chat',
        'deaths',
        'alerts',
        'game-audit',
        'gaps',
        'timeline',
      ]) {
        const res = await call(
          app,
          member,
          'GET',
          `/api/servers/${foreignServer}/logs/${log}`
        )
        expect(res.statusCode, log).toBe(404)
      }
    })
  })

  describe('panel audit', () => {
    it('rejects a NUL in a filter', async () => {
      for (const filter of ['action', 'actorId']) {
        const res = await call(app, owner, 'GET', `/api/audit?${filter}=a%00b`)
        expect(res.statusCode, filter).toBe(400)
      }
    })

    it('lists the community audit, filtered', async () => {
      await app.db.insert(auditLog).values([
        {
          organizationId,
          actorType: 'user',
          actorId: ownerId,
          actorLabel: 'owner@example.com',
          serverId: serverA,
          action: 'server.announce',
        },
        {
          organizationId: otherOrganizationId,
          actorType: 'user',
          actorId: ownerId,
          actorLabel: 'owner@example.com',
          action: 'server.announce',
        },
      ])
      const mine = await call(
        app,
        member,
        'GET',
        '/api/audit?action=server.announce'
      )
      expect(mine.json().items).toHaveLength(1)
      expect(mine.json().items[0]).toMatchObject({
        organizationId,
        serverId: serverA,
      })
      expect(
        (
          await call(app, member, 'GET', `/api/audit?serverId=${serverA}`)
        ).json().items
      ).toHaveLength(1)
      expect(
        (
          await call(
            app,
            member,
            'GET',
            `/api/audit?actorId=${ownerId}&action=server.announce`
          )
        ).json().items.length
      ).toBe(1)
      expect(
        (await call(app, member, 'GET', '/api/audit?actorId=nobody')).json()
          .items
      ).toEqual([])
    })
  })

  describe('community', () => {
    const FLAGS = {
      newAccountDays: 30,
      alertCount: 3,
      alertWindowDays: 7,
      watchIntervalMinutes: 15,
      positionIntervalSeconds: 10,
    }

    it('lets any member read the name, logo and thresholds', async () => {
      const res = await call(app, member, 'GET', '/api/community')
      expect(res.statusCode).toBe(200)
      expect(res.json()).toEqual({
        name: 'Ormod',
        slug: 'ormod',
        logo: null,
        ...FLAGS,
        requireSecondFactor: false,
        viewOnly: false,
        mcpUrl: null,
      })
      expect(await flagsOf(BO)).toEqual(['anticheat'])
    })

    it('keeps the update to the owner', async () => {
      for (const who of [admin, member]) {
        const denied = await call(app, who, 'PATCH', '/api/community', {
          alertCount: 5,
        })
        expect(denied.statusCode).toBe(403)
      }
      expect(
        (await call(app, member, 'GET', '/api/community')).json().alertCount
      ).toBe(3)

      const changed = await call(app, owner, 'PATCH', '/api/community', {
        alertCount: 5,
      })
      expect(changed.statusCode).toBe(200)
      expect(await flagsOf(BO)).toEqual([])

      const byOwner = await call(app, owner, 'PATCH', '/api/community', {
        alertCount: 3,
      })
      expect(byOwner.statusCode).toBe(200)
      expect(await flagsOf(BO)).toEqual(['anticheat'])
    })

    it('changes only the thresholds that were sent', async () => {
      const first = await call(app, owner, 'PATCH', '/api/community', {
        newAccountDays: 10,
      })
      expect(first.json()).toMatchObject({ ...FLAGS, newAccountDays: 10 })
      const second = await call(app, owner, 'PATCH', '/api/community', {
        alertWindowDays: 14,
      })
      expect(second.json()).toMatchObject({
        newAccountDays: 10,
        alertCount: 3,
        alertWindowDays: 14,
        name: 'Ormod',
      })
      await call(app, owner, 'PATCH', '/api/community', FLAGS)
    })

    it('changes the name and logo through better-auth', async () => {
      const res = await call(app, owner, 'PATCH', '/api/community', {
        name: '  Renamed  ',
        logo: 'https://example.com/logo.png',
      })
      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject({
        name: 'Renamed',
        logo: 'https://example.com/logo.png',
        ...FLAGS,
      })
      const [row] = await app.db
        .select()
        .from(organization)
        .where(eq(organization.id, organizationId))
      expect(row).toMatchObject({
        name: 'Renamed',
        logo: 'https://example.com/logo.png',
      })

      const cleared = await call(app, owner, 'PATCH', '/api/community', {
        name: 'Ormod',
        logo: null,
      })
      expect(cleared.json()).toMatchObject({ name: 'Ormod', logo: null })
    })

    it('keeps the name and logo to the owner and writes nothing', async () => {
      for (const body of [
        { name: 'Nope' },
        { logo: 'https://example.com/logo.png' },
        { name: 'Nope', alertCount: 9 },
        { logo: 'https://example.com/logo.png', alertCount: 9 },
      ]) {
        for (const who of [admin, member]) {
          const res = await call(app, who, 'PATCH', '/api/community', body)
          expect(res.statusCode, JSON.stringify(body)).toBe(403)
        }
      }
      const current = await call(app, owner, 'GET', '/api/community')
      expect(current.json()).toEqual({
        name: 'Ormod',
        slug: 'ormod',
        logo: null,
        ...FLAGS,
        requireSecondFactor: false,
        viewOnly: false,
        mcpUrl: null,
      })
    })

    it('rejects values outside the bounds and a logo that is not https', async () => {
      for (const body of [
        { newAccountDays: 0 },
        { alertCount: 1001 },
        { name: '' },
        { name: 'a\0b' },
        { logo: 'http://example.com/logo.png' },
        { logo: 'javascript:alert(1)' },
        { logo: 'not a url' },
      ]) {
        const res = await call(app, owner, 'PATCH', '/api/community', body)
        expect(res.statusCode, JSON.stringify(body)).toBe(400)
      }
    })

    it("never touches another community's name or thresholds", async () => {
      await call(app, owner, 'PATCH', '/api/community', {
        name: 'Changed',
        alertCount: 9,
      })
      const [other] = await app.db
        .select()
        .from(organization)
        .where(eq(organization.id, otherOrganizationId))
      expect(other?.name).toBe('Other')
      expect(await loadFlagSettings(app.db, otherOrganizationId)).toEqual(FLAGS)
      await call(app, owner, 'PATCH', '/api/community', {
        name: 'Ormod',
        alertCount: 3,
      })
    })

    it('audits the update', async () => {
      const audit = await call(
        app,
        owner,
        'GET',
        '/api/audit?action=community.update'
      )
      expect(audit.json().items.length).toBeGreaterThan(0)
    })
  })
})
