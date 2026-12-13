import type { DbClient, playerSession } from '@ormod/database'
import { and, gt, inArray, ipInfo, sql, steamProfile } from '@ormod/database'
import fp from 'fastify-plugin'
import { DAY_MS } from '../../lib/schemas.js'

export interface LookupsPluginOptions {
  lookupIntervalMs?: number
}

type Session = typeof playerSession.$inferSelect

interface Lookup {
  name: string
  idOf: (session: Session) => string | null
  run: (ids: string[]) => Promise<void>
}

const BATCH_SIZE = 100

const IP_TTL_MS = 7 * DAY_MS
const IP_FIELDS =
  'status,country,countryCode,regionName,city,isp,org,as,proxy,hosting,mobile,query'

interface IpApiItem {
  status: 'success' | 'fail'
  query: string
  country?: string
  countryCode?: string
  regionName?: string
  city?: string
  isp?: string
  org?: string
  as?: string
  proxy?: boolean
  hosting?: boolean
  mobile?: boolean
}

// the free endpoint is plain http and limited, the paid one is https with a key
const endpoint = (apiKey?: string): string => {
  if (apiKey) {
    return `https://pro.ip-api.com/batch?fields=${IP_FIELDS}&key=${encodeURIComponent(apiKey)}`
  }
  return `http://ip-api.com/batch?fields=${IP_FIELDS}`
}

export const lookupIps = async (
  db: DbClient,
  apiKey: string | undefined,
  ips: string[]
): Promise<void> => {
  const fresh = await db
    .select({ ip: ipInfo.ip })
    .from(ipInfo)
    .where(and(inArray(ipInfo.ip, ips), gt(ipInfo.expiresAt, new Date())))
  const known = new Set(
    fresh.map(({ ip }) => {
      return ip
    })
  )
  const stale = ips.filter((ip) => {
    return !known.has(ip)
  })
  if (stale.length === 0) return

  const res = await fetch(endpoint(apiKey), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(stale),
    signal: AbortSignal.timeout(15_000),
  })
  // the url holds the api key, so it stays out of the message
  if (!res.ok) throw new Error(`ip-api answered ${res.status}`)
  const items = (await res.json()) as IpApiItem[]
  if (items.length === 0) return

  const expiresAt = new Date(Date.now() + IP_TTL_MS)
  // a failed lookup, like a private address, still gets a row so it is not
  // asked again before it expires
  const rows = items.map((item) => {
    const ok = item.status === 'success'
    return {
      ip: item.query,
      country: ok ? (item.country ?? null) : null,
      countryCode: ok ? (item.countryCode ?? null) : null,
      region: ok ? (item.regionName ?? null) : null,
      city: ok ? (item.city ?? null) : null,
      isp: ok ? (item.isp ?? null) : null,
      org: ok ? (item.org ?? null) : null,
      asn: ok ? (item.as ?? null) : null,
      proxy: ok ? (item.proxy ?? null) : null,
      hosting: ok ? (item.hosting ?? null) : null,
      mobile: ok ? (item.mobile ?? null) : null,
      raw: item,
      expiresAt,
    }
  })
  await db
    .insert(ipInfo)
    .values(rows)
    .onConflictDoUpdate({
      target: ipInfo.ip,
      set: {
        country: sql`excluded.country`,
        countryCode: sql`excluded.country_code`,
        region: sql`excluded.region`,
        city: sql`excluded.city`,
        isp: sql`excluded.isp`,
        org: sql`excluded.org`,
        asn: sql`excluded.asn`,
        proxy: sql`excluded.proxy`,
        hosting: sql`excluded.hosting`,
        mobile: sql`excluded.mobile`,
        raw: sql`excluded.raw`,
        expiresAt: sql`excluded.expires_at`,
      },
    })
}

const STEAM_TTL_MS = 3 * DAY_MS
const STEAM_API = 'https://api.steampowered.com/ISteamUser'

interface Summary {
  steamid: string
  timecreated?: number
  communityvisibilitystate: number
}

interface Bans {
  SteamId: string
  CommunityBanned: boolean
  VACBanned: boolean
  NumberOfVACBans: number
  DaysSinceLastBan: number
  NumberOfGameBans: number
  EconomyBan: string
}

// the key travels in the query string, so errors never carry the url
const steamGet = async <T>(
  path: string,
  apiKey: string,
  steamIds: string[]
): Promise<T> => {
  const url = `${STEAM_API}/${path}?key=${encodeURIComponent(apiKey)}&steamids=${steamIds.join(',')}`
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  if (!res.ok) throw new Error(`steam answered ${res.status} for ${path}`)
  return (await res.json()) as T
}

const lookupSteamProfiles = async (
  db: DbClient,
  apiKey: string,
  steamIds: string[]
): Promise<void> => {
  const fresh = await db
    .select({ steamId: steamProfile.steamId })
    .from(steamProfile)
    .where(
      and(
        inArray(steamProfile.steamId, steamIds),
        gt(steamProfile.expiresAt, new Date())
      )
    )
  const known = new Set(
    fresh.map(({ steamId }) => {
      return steamId
    })
  )
  const stale = steamIds.filter((steamId) => {
    return !known.has(steamId)
  })
  if (stale.length === 0) return

  const [summaries, bans] = await Promise.all([
    steamGet<{ response: { players: Summary[] } }>(
      'GetPlayerSummaries/v2/',
      apiKey,
      stale
    ),
    steamGet<{ players: Bans[] }>('GetPlayerBans/v1/', apiKey, stale),
  ])
  const summaryOf = new Map(
    summaries.response.players.map((entry) => {
      return [entry.steamid, entry]
    })
  )
  const bansOf = new Map(
    bans.players.map((entry) => {
      return [entry.SteamId, entry]
    })
  )

  const now = Date.now()
  const expiresAt = new Date(now + STEAM_TTL_MS)
  // an id steam does not know still gets a row, so it is not asked again
  const rows = stale.map((steamId) => {
    const summary = summaryOf.get(steamId)
    const ban = bansOf.get(steamId)
    const banned =
      ban &&
      (ban.VACBanned || ban.NumberOfVACBans > 0 || ban.NumberOfGameBans > 0)
    return {
      steamId,
      // private profiles hide timecreated, so null means unknown
      accountCreatedAt: summary?.timecreated
        ? new Date(summary.timecreated * 1000)
        : null,
      profileVisibility: summary
        ? summary.communityvisibilitystate === 3
          ? 'public'
          : 'private'
        : null,
      vacBanned: ban?.VACBanned ?? null,
      vacBanCount: ban?.NumberOfVACBans ?? null,
      gameBanCount: ban?.NumberOfGameBans ?? null,
      communityBanned: ban?.CommunityBanned ?? null,
      economyBan: ban?.EconomyBan ?? null,
      lastBanAt: banned ? new Date(now - ban.DaysSinceLastBan * DAY_MS) : null,
      raw: { summary: summary ?? null, bans: ban ?? null },
      expiresAt,
    }
  })
  await db
    .insert(steamProfile)
    .values(rows)
    .onConflictDoUpdate({
      target: steamProfile.steamId,
      set: {
        accountCreatedAt: sql`excluded.account_created_at`,
        profileVisibility: sql`excluded.profile_visibility`,
        vacBanned: sql`excluded.vac_banned`,
        vacBanCount: sql`excluded.vac_ban_count`,
        gameBanCount: sql`excluded.game_ban_count`,
        communityBanned: sql`excluded.community_banned`,
        economyBan: sql`excluded.economy_ban`,
        lastBanAt: sql`excluded.last_ban_at`,
        raw: sql`excluded.raw`,
        expiresAt: sql`excluded.expires_at`,
      },
    })
}

export default fp<LookupsPluginOptions>(
  async (fastify, opts) => {
    const { queues, redis, db, live, log, config } = fastify
    if (!queues) return

    const lookups: Lookup[] = []
    if (config.IP_LOOKUP_ENABLED) {
      lookups.push({
        name: 'ip-lookup',
        idOf: (session) => {
          return session.ip
        },
        run: (ips) => {
          return lookupIps(db, config.IP_LOOKUP_API_KEY, ips)
        },
      })
    }
    const steamKey = config.STEAM_API_KEY
    if (steamKey) {
      lookups.push({
        name: 'steam-lookup',
        idOf: (session) => {
          return session.steamId
        },
        run: (steamIds) => {
          return lookupSteamProfiles(db, steamKey, steamIds)
        },
      })
    }

    // Joins add ids to a redis set, and one scheduled job a tick takes a batch
    // from it. One batch every 5 s stays under the 15 a minute that the free
    // ip-api endpoint allows, however many replicas run.
    for (const { name, run } of lookups) {
      const pending = `${name}:pending`
      await queues
        .queue(name)
        .upsertJobScheduler(
          name,
          { every: opts.lookupIntervalMs ?? 5_000 },
          { opts: { removeOnComplete: true, removeOnFail: true } }
        )
      let failing = false
      queues.worker(name, async () => {
        const ids = await redis.spop(pending, BATCH_SIZE)
        if (ids.length === 0) return
        try {
          await run(ids)
        } catch (err) {
          await redis.sadd(pending, ...ids)
          if (!failing) {
            failing = true
            log.error({ err, queue: name }, 'lookup failed')
          }
          throw err
        }
        if (failing) {
          failing = false
          log.info({ queue: name }, 'lookup works again')
        }
      })
    }

    live.on('record', (record) => {
      if (record.topic !== 'session' || record.data.leftAt) return
      for (const { name, idOf } of lookups) {
        const id = idOf(record.data)
        if (!id) continue
        redis.sadd(`${name}:pending`, id).catch((err: unknown) => {
          log.error({ err, queue: name }, 'could not queue a lookup')
        })
      }
    })
  },
  {
    name: 'lookups',
    dependencies: ['@fastify/env', 'database', 'redis', 'queues', 'rcon'],
  }
)
