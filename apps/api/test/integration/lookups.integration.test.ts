import { setTimeout as sleep } from 'node:timers/promises'
import type { playerSession } from '@ormod/database'
import { eq, inArray, ipInfo, steamProfile } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { DAY_MS } from '#lib/schemas.js'
import { bootApp, setAppEnv, startContainers } from '../helpers/integration.js'

interface Call {
  url: string
  body?: string
}

describe('lookups', () => {
  let app: FastifyInstance
  const calls: Call[] = []
  const realFetch = globalThis.fetch

  const ipApi = (ips: string[]) => {
    return ips.map((ip) => {
      if (ip.startsWith('10.')) return { status: 'fail', query: ip }
      return {
        status: 'success',
        query: ip,
        country: 'Sweden',
        countryCode: 'SE',
        regionName: 'Stockholm',
        city: 'Stockholm',
        isp: 'Isp',
        org: 'Org',
        as: 'AS1 Example',
        proxy: ip === '8.8.8.8',
        hosting: false,
        mobile: false,
      }
    })
  }

  // only the lookup providers are answered, redis and postgres use sockets
  const stubFetch = () => {
    vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
      const url = String(input)
      calls.push({ url, body: init?.body as string | undefined })
      if (url.includes('ip-api.com')) {
        const ips = JSON.parse(init?.body as string) as string[]
        return Response.json(ipApi(ips))
      }
      const ids = new URL(url).searchParams.get('steamids')?.split(',') ?? []
      if (url.includes('GetPlayerSummaries')) {
        return Response.json({
          response: {
            players: ids.map((steamid, index) => {
              return {
                steamid,
                communityvisibilitystate: index === 0 ? 3 : 1,
                ...(index === 0 ? { timecreated: 1_600_000_000 } : {}),
              }
            }),
          },
        })
      }
      return Response.json({
        players: ids.map((SteamId, index) => {
          return {
            SteamId,
            CommunityBanned: false,
            VACBanned: index === 0,
            NumberOfVACBans: index === 0 ? 1 : 0,
            DaysSinceLastBan: 10,
            NumberOfGameBans: 0,
            EconomyBan: 'none',
          }
        }),
      })
    })
  }

  const join = (steamId: string, ip: string | null, leftAt: Date | null) => {
    app.live.emit('record', {
      serverId: 'server',
      organizationId: 'org',
      topic: 'session',
      data: {
        id: `session-${steamId}`,
        serverId: 'server',
        steamId,
        eventId: null,
        joinedAt: new Date(),
        leftAt,
        name: 'Alex',
        ip,
        leaveReason: null,
        ownerSteamId: null,
        inferred: false,
      } satisfies typeof playerSession.$inferSelect,
    })
  }

  const boot = async (env: Record<string, string | undefined>) => {
    const containers = await startContainers()
    setAppEnv({
      DATABASE_URL: containers.databaseUrl,
      REDIS_URL: containers.redisUrl,
    })
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    app = await bootApp({ lookupIntervalMs: 100 })
  }

  afterEach(async () => {
    calls.length = 0
    vi.stubGlobal('fetch', realFetch)
    await app?.close()
  })

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  describe('enabled', () => {
    it('looks up the joins in batches and stores them', async () => {
      stubFetch()
      await boot({ IP_LOOKUP_ENABLED: 'true', STEAM_API_KEY: 'steam-key' })
      join('76561198000000011', '8.8.8.8', null)
      join('76561198000000012', '1.1.1.1', null)
      join('76561198000000013', '10.0.0.5', null)

      await vi.waitFor(async () => {
        const rows = await app.db.select().from(ipInfo)
        expect(rows).toHaveLength(3)
      })
      await vi.waitFor(async () => {
        const rows = await app.db.select().from(steamProfile)
        expect(rows).toHaveLength(3)
      })

      // a tick can land between the joins, so the ips may take two batches
      const asked = calls
        .filter((call) => {
          return call.url.includes('ip-api.com')
        })
        .flatMap((call) => {
          return JSON.parse(call.body ?? '[]') as string[]
        })
      expect(asked.sort()).toEqual(['1.1.1.1', '10.0.0.5', '8.8.8.8'])

      const ips = await app.db.select().from(ipInfo)
      const proxy = ips.find((row) => {
        return row.ip === '8.8.8.8'
      })
      expect(proxy).toMatchObject({
        countryCode: 'SE',
        region: 'Stockholm',
        asn: 'AS1 Example',
        proxy: true,
      })
      expect(proxy?.expiresAt.getTime()).toBeGreaterThan(
        Date.now() + 6 * DAY_MS
      )
      // a private address is stored as a failure so it is not asked again
      const priv = ips.find((row) => {
        return row.ip === '10.0.0.5'
      })
      expect(priv).toMatchObject({ country: null, proxy: null })
      expect(priv?.raw).toMatchObject({ status: 'fail' })

      const profiles = await app.db
        .select()
        .from(steamProfile)
        .where(
          inArray(steamProfile.steamId, [
            '76561198000000011',
            '76561198000000012',
          ])
        )
      const first = profiles.find((p) => {
        return p.steamId === '76561198000000011'
      })
      const second = profiles.find((p) => {
        return p.steamId === '76561198000000012'
      })
      expect(first).toMatchObject({
        profileVisibility: 'public',
        vacBanned: true,
        vacBanCount: 1,
        economyBan: 'none',
      })
      expect(first?.accountCreatedAt?.getTime()).toBe(1_600_000_000_000)
      expect(first?.lastBanAt?.getTime()).toBeLessThan(Date.now() - 9 * DAY_MS)
      expect(second).toMatchObject({
        profileVisibility: 'private',
        accountCreatedAt: null,
        lastBanAt: null,
      })
    })

    it('skips entries that are still fresh and sessions that are over', async () => {
      stubFetch()
      await boot({ IP_LOOKUP_ENABLED: 'true', STEAM_API_KEY: 'steam-key' })
      const fresh = new Date(Date.now() + DAY_MS)
      await app.db
        .insert(ipInfo)
        .values({ ip: '5.5.5.5', raw: {}, expiresAt: fresh })
      await app.db.insert(steamProfile).values({
        steamId: '76561198000000021',
        raw: {},
        expiresAt: fresh,
      })
      await app.db.insert(ipInfo).values({
        ip: '6.6.6.6',
        raw: {},
        expiresAt: new Date(Date.now() - 1000),
      })

      join('76561198000000021', '5.5.5.5', null)
      join('76561198000000022', '7.7.7.7', new Date())
      join('76561198000000023', null, null)
      join('76561198000000024', '6.6.6.6', null)

      await vi.waitFor(async () => {
        const [row] = await app.db
          .select()
          .from(ipInfo)
          .where(inArray(ipInfo.ip, ['6.6.6.6']))
        expect(row?.expiresAt.getTime()).toBeGreaterThan(Date.now())
      })
      await vi.waitFor(async () => {
        const rows = await app.db
          .select()
          .from(steamProfile)
          .where(
            inArray(steamProfile.steamId, [
              '76561198000000023',
              '76561198000000024',
            ])
          )
        expect(rows).toHaveLength(2)
      })
      const asked = (needle: string) => {
        return calls
          .filter((call) => {
            return call.url.includes(needle)
          })
          .flatMap((call) => {
            return (
              new URL(call.url).searchParams.get('steamids')?.split(',') ?? []
            )
          })
          .sort()
      }
      // the stale ip row does not make the steam profile stale, and a fresh
      // profile or an ended session asks for nothing
      expect(asked('GetPlayerBans')).toEqual([
        '76561198000000023',
        '76561198000000024',
      ])
      const ipCall = calls.find((call) => {
        return call.url.includes('ip-api.com')
      })
      expect(JSON.parse(ipCall?.body ?? '[]')).toEqual(['6.6.6.6'])
    })
  })

  describe('failing', () => {
    it('logs a failing lookup once and its recovery once', async () => {
      let down = true
      vi.stubGlobal('fetch', async (input: string | URL) => {
        const url = String(input)
        calls.push({ url })
        if (!url.includes('ip-api.com')) throw new Error('unexpected request')
        if (down) return new Response(null, { status: 500 })
        return Response.json([{ status: 'success', query: '9.9.9.9' }])
      })
      await boot({ IP_LOOKUP_ENABLED: 'true', STEAM_API_KEY: undefined })
      const error = vi.spyOn(app.log, 'error')
      const info = vi.spyOn(app.log, 'info')
      join('76561198000000031', '9.9.9.9', null)

      await vi.waitFor(() => {
        expect(calls.length).toBeGreaterThanOrEqual(3)
      })
      const failed = error.mock.calls.filter(([, message]) => {
        return message === 'lookup failed'
      })
      expect(failed).toHaveLength(1)

      down = false
      await vi.waitFor(async () => {
        const rows = await app.db
          .select()
          .from(ipInfo)
          .where(eq(ipInfo.ip, '9.9.9.9'))
        expect(rows).toHaveLength(1)
      })
      const recovered = info.mock.calls.filter(([, message]) => {
        return message === 'lookup works again'
      })
      expect(recovered).toHaveLength(1)
    })
  })

  describe('disabled', () => {
    it('queues nothing without the flag or the key', async () => {
      stubFetch()
      await boot({ IP_LOOKUP_ENABLED: 'false', STEAM_API_KEY: undefined })
      join('76561198000000031', '1.1.1.1', null)
      await sleep(300)

      expect(calls).toHaveLength(0)
      expect(await app.redis.scard('ip-lookup:pending')).toBe(0)
      expect(await app.redis.scard('steam-lookup:pending')).toBe(0)
      expect(await app.db.select().from(ipInfo)).toHaveLength(0)
    })
  })
})
