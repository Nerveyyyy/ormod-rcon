import { randomUUIDv7 } from 'node:crypto'
import {
  anticheatAlert,
  ban,
  base,
  baseAuth,
  eq,
  ipInfo,
  organization,
  organizationSettings,
  player,
  playerSession,
  steamProfile,
  watchedPlayer,
} from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { computeFlags, loadFlagSettings } from '#lib/player-flags.js'
import type { PlayerFlag } from '#lib/schemas.js'
import { DAY_MS } from '#lib/schemas.js'
import {
  asMember,
  call,
  insertServer,
  startApp,
} from '../helpers/integration.js'

const ago = (days: number) => {
  return new Date(Date.now() - days * DAY_MS)
}

describe('player flags', () => {
  let app: FastifyInstance
  let organizationId = ''
  let otherOrganizationId = ''
  let serverId = ''
  let otherServerId = ''
  let counter = 0

  const newOrg = async (): Promise<string> => {
    const id = randomUUIDv7()
    await app.db.insert(organization).values({
      id,
      name: id,
      slug: id,
      createdAt: new Date(),
    })
    return id
  }
  // a fresh id per test keeps the cases apart in the shared tables
  const steamId = (): string => {
    counter += 1
    return `7656119800${String(counter).padStart(7, '0')}`
  }
  const session = (
    id: string,
    ip: string | null,
    joinedAt = new Date(),
    on = serverId
  ) => {
    return app.db.insert(playerSession).values({
      serverId: on,
      steamId: id,
      joinedAt,
      leftAt: joinedAt,
      name: 'Alex',
      ip,
    })
  }
  const profile = (
    id: string,
    values: Partial<typeof steamProfile.$inferInsert>
  ) => {
    return app.db
      .insert(steamProfile)
      .values({ steamId: id, raw: {}, expiresAt: ago(-1), ...values })
  }
  const flagsOf = async (id: string): Promise<PlayerFlag[]> => {
    const flags = await computeFlags(app.db, organizationId, [id])
    return flags.get(id) ?? []
  }

  beforeAll(async () => {
    app = (await startApp()).app
    organizationId = await newOrg()
    otherOrganizationId = await newOrg()
    serverId = await insertServer(app, organizationId)
    otherServerId = await insertServer(app, otherOrganizationId)
  })

  afterAll(async () => {
    await app.close()
  })

  it('returns an entry for every player and none for an empty list', async () => {
    const a = steamId()
    const flags = await computeFlags(app.db, organizationId, [a, steamId()])
    expect(flags.size).toBe(2)
    expect(flags.get(a)).toEqual([])
    expect((await computeFlags(app.db, organizationId, [])).size).toBe(0)
  })

  describe('vpn', () => {
    it('flags a proxy or hosting address on the latest session', async () => {
      const [proxied, hosted, clean] = [steamId(), steamId(), steamId()]
      await app.db.insert(ipInfo).values([
        {
          ip: '30.0.0.1',
          proxy: true,
          hosting: false,
          raw: {},
          expiresAt: ago(-1),
        },
        {
          ip: '30.0.0.2',
          proxy: false,
          hosting: true,
          raw: {},
          expiresAt: ago(-1),
        },
        {
          ip: '30.0.0.3',
          proxy: false,
          hosting: false,
          raw: {},
          expiresAt: ago(-1),
        },
      ])
      await session(proxied, '30.0.0.1')
      await session(hosted, '30.0.0.2')
      await session(clean, '30.0.0.3')

      expect(await flagsOf(proxied)).toEqual(['vpn'])
      expect(await flagsOf(hosted)).toEqual(['vpn'])
      expect(await flagsOf(clean)).toEqual([])
    })

    it('judges the newest session, not an older one', async () => {
      const id = steamId()
      await app.db
        .insert(ipInfo)
        .values({ ip: '31.0.0.1', proxy: true, raw: {}, expiresAt: ago(-1) })
      await session(id, '31.0.0.1', ago(5))
      await session(id, '31.0.0.9', ago(1))
      expect(await flagsOf(id)).toEqual([])
    })

    it('judges the last public address when a server reports a private one', async () => {
      const id = steamId()
      await app.db
        .insert(ipInfo)
        .values({ ip: '33.0.0.1', proxy: true, raw: {}, expiresAt: ago(-1) })
      await session(id, '33.0.0.1', ago(5))
      await session(id, '172.18.0.1', ago(1))
      expect(await flagsOf(id)).toEqual(['vpn'])
    })

    it('ignores an address that was never looked up', async () => {
      const id = steamId()
      await session(id, '32.0.0.1')
      expect(await flagsOf(id)).toEqual([])
    })
  })

  describe('steam profile', () => {
    it('flags an account younger than the threshold, not an older or unknown one', async () => {
      const [young, old, unknown] = [steamId(), steamId(), steamId()]
      await profile(young, { accountCreatedAt: ago(5) })
      await profile(old, { accountCreatedAt: ago(400) })
      await profile(unknown, { accountCreatedAt: null })

      expect(await flagsOf(young)).toEqual(['new_account'])
      expect(await flagsOf(old)).toEqual([])
      expect(await flagsOf(unknown)).toEqual([])
    })

    it('flags a private profile', async () => {
      const [hidden, open] = [steamId(), steamId()]
      await profile(hidden, { profileVisibility: 'private' })
      await profile(open, { profileVisibility: 'public' })

      expect(await flagsOf(hidden)).toEqual(['private_profile'])
      expect(await flagsOf(open)).toEqual([])
    })

    it('flags vac and game bans, not a clean record', async () => {
      const [vac, counted, game, clean] = [
        steamId(),
        steamId(),
        steamId(),
        steamId(),
      ]
      await profile(vac, { vacBanned: true })
      await profile(counted, { vacBanned: false, vacBanCount: 2 })
      await profile(game, { gameBanCount: 1 })
      await profile(clean, {
        vacBanned: false,
        vacBanCount: 0,
        gameBanCount: 0,
        communityBanned: true,
      })

      expect(await flagsOf(vac)).toEqual(['game_bans'])
      expect(await flagsOf(counted)).toEqual(['game_bans'])
      expect(await flagsOf(game)).toEqual(['game_bans'])
      expect(await flagsOf(clean)).toEqual([])
    })
  })

  describe('shared ip with a banned player', () => {
    const banPlayer = (
      id: string,
      values: Partial<typeof ban.$inferInsert> = {}
    ) => {
      return app.db.insert(ban).values({
        organizationId,
        type: 'player',
        steamId: id,
        reason: 'cheating',
        scope: 'all',
        source: 'panel',
        ...values,
      })
    }

    it('flags a player who used the ip of an actively banned one', async () => {
      const [player, banned] = [steamId(), steamId()]
      await session(player, '40.0.0.1')
      await session(banned, '40.0.0.1', ago(10))
      await banPlayer(banned)

      expect(await flagsOf(player)).toEqual(['shared_ip_with_banned'])
      // the banned player shares the ip only with themselves
      expect(await flagsOf(banned)).toEqual([])
    })

    it('ignores a private address every player gets from the game server', async () => {
      const addresses = [
        '172.18.0.1',
        '10.0.0.1',
        '192.168.1.1',
        '100.64.0.1',
        '::ffff:172.18.0.1',
        'fdba:17c8:6c94::1011',
      ]
      for (const ip of addresses) {
        const [player, banned] = [steamId(), steamId()]
        await session(player, ip)
        await session(banned, ip)
        await banPlayer(banned)
        expect(await flagsOf(player), ip).toEqual([])
      }
    })

    it('still compares public addresses next to the private ranges', async () => {
      for (const ip of ['172.32.0.1', '100.128.0.1', '2001:db8::1']) {
        const [player, banned] = [steamId(), steamId()]
        await session(player, ip)
        await session(banned, ip)
        await banPlayer(banned)
        expect(await flagsOf(player), ip).toEqual(['shared_ip_with_banned'])
      }
    })

    it('ignores a ban that has expired', async () => {
      const [player, banned] = [steamId(), steamId()]
      await session(player, '42.0.0.1')
      await session(banned, '42.0.0.1')
      await banPlayer(banned, { expiresAt: new Date(Date.now() - 1000) })
      expect(await flagsOf(player)).toEqual([])

      const [later, laterBanned] = [steamId(), steamId()]
      await session(later, '42.0.0.2')
      await session(laterBanned, '42.0.0.2')
      await banPlayer(laterBanned, { expiresAt: new Date(Date.now() + DAY_MS) })
      expect(await flagsOf(later)).toEqual(['shared_ip_with_banned'])
    })

    it('ignores a lifted ban, another ip and a ban in another org', async () => {
      const [lifted, apart, foreign] = [steamId(), steamId(), steamId()]
      const [liftedBanned, apartBanned, foreignBanned] = [
        steamId(),
        steamId(),
        steamId(),
      ]
      await session(lifted, '41.0.0.1')
      await session(liftedBanned, '41.0.0.1')
      await banPlayer(liftedBanned, { liftedAt: new Date() })

      await session(apart, '41.0.0.2')
      await session(apartBanned, '41.0.0.3')
      await banPlayer(apartBanned)

      await session(foreign, '41.0.0.4')
      await session(foreignBanned, '41.0.0.4', new Date(), otherServerId)
      await banPlayer(foreignBanned, { organizationId: otherOrganizationId })

      expect(await flagsOf(lifted)).toEqual([])
      expect(await flagsOf(apart)).toEqual([])
      expect(await flagsOf(foreign)).toEqual([])
    })
  })

  describe('shared base with a banned player', () => {
    const banPlayer = (
      id: string,
      values: Partial<typeof ban.$inferInsert> = {}
    ) => {
      return app.db.insert(ban).values({
        organizationId,
        type: 'player',
        steamId: id,
        reason: 'cheating',
        scope: 'all',
        source: 'panel',
        ...values,
      })
    }
    const newBase = async (on = serverId): Promise<string> => {
      counter += 1
      const [row] = await app.db
        .insert(base)
        .values({
          serverId: on,
          gameBaseId: counter,
          x: 0,
          y: 0,
          z: 0,
          poi: false,
          firstSeenAt: new Date(),
          lastSeenAt: new Date(),
        })
        .returning({ id: base.id })
      return row!.id
    }
    const authorize = (baseId: string, id: string, closed = false) => {
      return app.db.insert(baseAuth).values({
        baseId,
        steamId: id,
        authorizedAt: ago(5),
        removedAt: closed ? ago(1) : null,
      })
    }

    it('flags a player authorized on a base of a banned one, closed rows too', async () => {
      const [player, banned] = [steamId(), steamId()]
      const shared = await newBase()
      await authorize(shared, banned)
      await authorize(shared, player)
      await banPlayer(banned)
      expect(await flagsOf(player)).toEqual(['shared_base_with_banned'])

      const [leaver, leaverBanned] = [steamId(), steamId()]
      const closedBase = await newBase()
      await authorize(closedBase, leaverBanned, true)
      await authorize(closedBase, leaver, true)
      await banPlayer(leaverBanned)
      expect(await flagsOf(leaver)).toEqual(['shared_base_with_banned'])
    })

    it('ignores the banned player on their own base', async () => {
      const banned = steamId()
      await authorize(await newBase(), banned)
      await banPlayer(banned)
      expect(await flagsOf(banned)).toEqual([])
    })

    it('ignores a lifted or expired ban and a base that is not shared', async () => {
      const [lifted, expired, apart] = [steamId(), steamId(), steamId()]
      const [liftedBanned, expiredBanned, apartBanned] = [
        steamId(),
        steamId(),
        steamId(),
      ]
      const one = await newBase()
      await authorize(one, liftedBanned)
      await authorize(one, lifted)
      await banPlayer(liftedBanned, { liftedAt: new Date() })

      const two = await newBase()
      await authorize(two, expiredBanned)
      await authorize(two, expired)
      await banPlayer(expiredBanned, { expiresAt: new Date(Date.now() - 1000) })

      await authorize(await newBase(), apartBanned)
      await authorize(await newBase(), apart)
      await banPlayer(apartBanned)

      expect(await flagsOf(lifted)).toEqual([])
      expect(await flagsOf(expired)).toEqual([])
      expect(await flagsOf(apart)).toEqual([])
    })

    it('ignores a base on another community server and a ban in another org', async () => {
      const [foreign, other] = [steamId(), steamId()]
      const [foreignBanned, otherBanned] = [steamId(), steamId()]
      const away = await newBase(otherServerId)
      await authorize(away, foreignBanned)
      await authorize(away, foreign)
      await banPlayer(foreignBanned, { organizationId: otherOrganizationId })

      const here = await newBase()
      await authorize(here, otherBanned)
      await authorize(here, other)
      await banPlayer(otherBanned, { organizationId: otherOrganizationId })

      expect(await flagsOf(foreign)).toEqual([])
      expect(await flagsOf(other)).toEqual([])
    })
  })

  describe('anticheat', () => {
    const alerts = (
      id: string,
      count: number,
      daysAgo: number,
      on = serverId
    ) => {
      return app.db.insert(anticheatAlert).values(
        Array.from({ length: count }, () => {
          return {
            serverId: on,
            occurredAt: ago(daysAgo),
            eventId: randomUUIDv7(),
            steamId: id,
            violation: 'speed',
            x: 0,
            y: 0,
            z: 0,
          }
        })
      )
    }

    it('flags the alert count inside the window', async () => {
      const [enough, few, old] = [steamId(), steamId(), steamId()]
      await alerts(enough, 3, 1)
      await alerts(few, 2, 1)
      await alerts(old, 3, 30)

      expect(await flagsOf(enough)).toEqual(['anticheat'])
      expect(await flagsOf(few)).toEqual([])
      expect(await flagsOf(old)).toEqual([])
    })

    it('counts only the org servers', async () => {
      const id = steamId()
      await alerts(id, 2, 1)
      await alerts(id, 5, 1, otherServerId)
      expect(await flagsOf(id)).toEqual([])
    })
  })

  describe('loadFlagSettings', () => {
    it('falls back to the defaults without a row', async () => {
      expect(await loadFlagSettings(app.db, organizationId)).toEqual({
        newAccountDays: 30,
        alertCount: 3,
        alertWindowDays: 7,
        watchIntervalMinutes: 15,
        positionIntervalSeconds: 10,
      })
    })

    it('uses the stored thresholds', async () => {
      const id = steamId()
      await profile(id, { accountCreatedAt: ago(10) })
      await app.db.insert(anticheatAlert).values(
        [1, 2].map(() => {
          return {
            serverId,
            occurredAt: ago(20),
            eventId: randomUUIDv7(),
            steamId: id,
            violation: 'speed',
            x: 0,
            y: 0,
            z: 0,
          }
        })
      )
      expect(await flagsOf(id)).toEqual(['new_account'])

      await app.db.insert(organizationSettings).values({
        organizationId,
        newAccountDays: 5,
        alertCount: 2,
        alertWindowDays: 30,
      })
      const settings = await loadFlagSettings(app.db, organizationId)
      expect(settings).toEqual({
        newAccountDays: 5,
        alertCount: 2,
        alertWindowDays: 30,
        watchIntervalMinutes: 15,
        positionIntervalSeconds: 10,
      })
      expect(await flagsOf(id)).toEqual(['anticheat'])
    })
  })

  describe('player list filters', () => {
    let cookie = ''
    let hubOrganizationId = ''
    let hubServerId = ''
    let secondServerId = ''
    const watched = steamId()
    const vpn = steamId()
    const fresh = steamId()
    const priv = steamId()
    const bans = steamId()
    const sharing = steamId()
    const noisy = steamId()
    const plain = steamId()
    const banned = steamId()
    const crew = steamId()

    const known = (id: string, minutesAgo: number) => {
      const at = new Date(Date.now() - minutesAgo * 60_000)
      return app.db.insert(player).values({
        organizationId: hubOrganizationId,
        steamId: id,
        name: id,
        firstSeenAt: at,
        lastSeenAt: at,
      })
    }
    const joined = (
      id: string,
      ip: string | null,
      on = hubServerId,
      open = false
    ) => {
      return app.db.insert(playerSession).values({
        serverId: on,
        steamId: id,
        joinedAt: new Date(),
        leftAt: open ? null : new Date(),
        name: id,
        ip,
      })
    }
    const list = async (query: string) => {
      const res = await call(app, cookie, 'GET', `/api/players?${query}`)
      expect(res.statusCode).toBe(200)
      return res.json() as {
        items: { steamId: string; flags: PlayerFlag[] }[]
        nextCursor: string | null
      }
    }
    const ids = async (query: string) => {
      return (await list(query)).items.map((item) => {
        return item.steamId
      })
    }

    beforeAll(async () => {
      cookie = await asMember(app, 'member', [
        { serverId: null, role: 'viewer' },
      ])
      const orgs = await app.db.select().from(organization)
      hubOrganizationId = orgs.find(({ id }) => {
        return id !== organizationId && id !== otherOrganizationId
      })!.id
      hubServerId = await insertServer(app, hubOrganizationId, 'Hub one')
      secondServerId = await insertServer(app, hubOrganizationId, 'Hub two')

      const everyone = [
        watched,
        vpn,
        fresh,
        priv,
        bans,
        sharing,
        noisy,
        plain,
        banned,
        crew,
      ]
      for (const [index, id] of everyone.entries()) await known(id, index + 1)

      await app.db.insert(watchedPlayer).values({
        organizationId: hubOrganizationId,
        steamId: watched,
        reason: 'x',
      })
      await app.db
        .insert(ipInfo)
        .values({ ip: '60.0.0.1', proxy: true, raw: {}, expiresAt: ago(-1) })
      await joined(vpn, '60.0.0.1')
      await profile(fresh, { accountCreatedAt: ago(2) })
      await profile(priv, { profileVisibility: 'private' })
      await profile(bans, { gameBanCount: 1 })
      await joined(sharing, '60.0.0.2')
      await joined(banned, '60.0.0.2')
      await app.db.insert(ban).values({
        organizationId: hubOrganizationId,
        type: 'player',
        steamId: banned,
        reason: 'cheating',
        scope: 'all',
        source: 'panel',
      })
      await app.db.insert(anticheatAlert).values(
        Array.from({ length: 3 }, () => {
          return {
            serverId: hubServerId,
            occurredAt: ago(1),
            eventId: randomUUIDv7(),
            steamId: noisy,
            violation: 'speed',
            x: 0,
            y: 0,
            z: 0,
          }
        })
      )
      const [crewBase] = await app.db
        .insert(base)
        .values({
          serverId: hubServerId,
          gameBaseId: 1,
          x: 0,
          y: 0,
          z: 0,
          poi: false,
          firstSeenAt: new Date(),
          lastSeenAt: new Date(),
        })
        .returning({ id: base.id })
      await app.db.insert(baseAuth).values(
        [banned, crew].map((id) => {
          return { baseId: crewBase!.id, steamId: id, authorizedAt: ago(2) }
        })
      )
      // online: one on each server
      await joined(plain, null, hubServerId, true)
      await joined(watched, null, secondServerId, true)
    })

    it.each([
      ['watched', watched],
      ['vpn', vpn],
      ['new_account', fresh],
      ['private_profile', priv],
      ['game_bans', bans],
      ['shared_ip_with_banned', sharing],
      ['shared_base_with_banned', crew],
      ['anticheat', noisy],
    ])('filters by the %s flag', async (flag, expected) => {
      const { items } = await list(`flag=${flag}&limit=100`)
      expect(
        items.map((item) => {
          return item.steamId
        })
      ).toEqual([expected])
      expect(items[0]!.flags).toContain(flag)
    })

    it('matches any of several flags and pages through them', async () => {
      const query = 'flag=vpn&flag=new_account&flag=anticheat&flag=watched'
      // newest first: watched, vpn, fresh, noisy by last seen
      const first = await list(`${query}&limit=3`)
      expect(
        first.items.map((item) => {
          return item.steamId
        })
      ).toEqual([watched, vpn, fresh])
      expect(first.nextCursor).not.toBeNull()
      const second = await list(`${query}&limit=3&cursor=${first.nextCursor}`)
      expect(
        second.items.map((item) => {
          return item.steamId
        })
      ).toEqual([noisy])
      expect(second.nextCursor).toBeNull()
    })

    it('still reports every flag on a filtered row', async () => {
      await app.db.insert(watchedPlayer).values({
        organizationId: hubOrganizationId,
        steamId: priv,
        reason: 'x',
      })
      const { items } = await list('flag=private_profile')
      expect(items[0]!.flags.sort()).toEqual(['private_profile', 'watched'])
      await app.db.delete(watchedPlayer).where(eq(watchedPlayer.steamId, priv))
    })

    it('filters by online and by server', async () => {
      expect((await ids('online=true')).sort()).toEqual([plain, watched].sort())
      expect(await ids(`online=true&serverId=${secondServerId}`)).toEqual([
        watched,
      ])
      expect((await ids(`serverId=${hubServerId}`)).sort()).toEqual(
        [vpn, sharing, banned, plain].sort()
      )
      const offline = await ids('online=false&limit=100')
      expect(offline).not.toContain(plain)
      expect(offline).not.toContain(watched)
      expect(offline).toContain(vpn)
    })

    it('combines a flag with online', async () => {
      expect(await ids('flag=watched&online=true')).toEqual([watched])
      expect(await ids('flag=vpn&online=true')).toEqual([])
    })

    it('rejects an unknown flag and a server of another community', async () => {
      expect(
        (await call(app, cookie, 'GET', '/api/players?flag=nope')).statusCode
      ).toBe(400)
      const res = await call(
        app,
        cookie,
        'GET',
        `/api/players?serverId=${otherServerId}`
      )
      expect(res.statusCode).toBe(404)
      expect(res.json().code).toBe('SERVER_NOT_FOUND')
    })
  })
})
