import type { DbClient, SQL, SQLWrapper } from '@ormod/database'
import {
  alias,
  and,
  anticheatAlert,
  ban,
  base,
  baseAuth,
  desc,
  eq,
  gt,
  gte,
  inArray,
  ipInfo,
  isNull,
  or,
  organizationSettings,
  playerSession,
  sql,
  steamProfile,
  watchedPlayer,
} from '@ormod/database'
import { orgServers } from './assert-server.js'
import { hasPublicIp } from './public-ip.js'
import { DAY_MS, FlagSettings, PlayerFlag } from './schemas.js'

export const loadFlagSettings = async (
  db: DbClient,
  organizationId: string
): Promise<FlagSettings> => {
  const [row] = await db
    .select()
    .from(organizationSettings)
    .where(eq(organizationSettings.organizationId, organizationId))
  return FlagSettings.parse(row ?? {})
}

const mate = alias(baseAuth, 'mate')

const exists = (query: SQLWrapper) => {
  return sql<boolean>`exists (${query})`
}

// One SQL condition per flag for the player whose steam id is `steamId`, an
// outer column or expression. The player list filters with these and
// computeFlags selects them, so each rule lives here once.
export const flagConditions = (
  db: DbClient,
  organizationId: string,
  settings: FlagSettings,
  steamId: SQLWrapper
): Record<PlayerFlag, SQL<boolean>> => {
  const { newAccountDays, alertCount, alertWindowDays } = settings
  const servers = orgServers(db, organizationId)
  const profile = (where: SQL | undefined) => {
    return exists(
      db
        .select({ one: sql`1` })
        .from(steamProfile)
        .where(and(eq(steamProfile.steamId, steamId), where))
    )
  }
  const usedHere = and(
    eq(playerSession.steamId, steamId),
    inArray(playerSession.serverId, servers),
    hasPublicIp
  )

  return {
    new_account: profile(
      gte(
        steamProfile.accountCreatedAt,
        new Date(Date.now() - newAccountDays * DAY_MS)
      )
    ),
    private_profile: profile(eq(steamProfile.profileVisibility, 'private')),
    game_bans: profile(
      or(
        eq(steamProfile.vacBanned, true),
        gt(steamProfile.vacBanCount, 0),
        gt(steamProfile.gameBanCount, 0)
      )
    ),
    // the latest public address on the community's servers
    vpn: exists(
      db
        .select({ one: sql`1` })
        .from(ipInfo)
        .where(
          and(
            eq(
              ipInfo.ip,
              sql`(${db
                .select({ ip: playerSession.ip })
                .from(playerSession)
                .where(usedHere)
                .orderBy(desc(playerSession.joinedAt))
                .limit(1)})`
            ),
            sql`(${ipInfo.proxy} or ${ipInfo.hosting})`
          )
        )
    ),
    // any address the player used, also used by someone with an active ban
    shared_ip_with_banned: exists(
      db
        .select({ one: sql`1` })
        .from(playerSession)
        .where(
          and(
            usedHere,
            inArray(
              playerSession.ip,
              db
                .select({ ip: sql<string>`${playerSession.ip}` })
                .from(playerSession)
                .innerJoin(
                  ban,
                  and(
                    eq(ban.steamId, playerSession.steamId),
                    eq(ban.organizationId, organizationId),
                    isNull(ban.liftedAt),
                    or(isNull(ban.expiresAt), gt(ban.expiresAt, new Date()))
                  )
                )
                .where(
                  and(
                    sql`${playerSession.steamId} <> ${steamId}`,
                    inArray(playerSession.serverId, servers)
                  )
                )
            )
          )
        )
    ),
    // authorized on a base of the community's, where someone with an active
    // ban was authorized too
    shared_base_with_banned: exists(
      db
        .select({ one: sql`1` })
        .from(baseAuth)
        .innerJoin(base, eq(base.id, baseAuth.baseId))
        .where(
          and(
            eq(baseAuth.steamId, steamId),
            inArray(base.serverId, servers),
            exists(
              db
                .select({ one: sql`1` })
                .from(mate)
                .innerJoin(
                  ban,
                  and(
                    eq(ban.steamId, mate.steamId),
                    eq(ban.organizationId, organizationId),
                    isNull(ban.liftedAt),
                    or(isNull(ban.expiresAt), gt(ban.expiresAt, new Date()))
                  )
                )
                .where(
                  and(
                    eq(mate.baseId, baseAuth.baseId),
                    sql`${mate.steamId} <> ${steamId}`
                  )
                )
            )
          )
        )
    ),
    anticheat: sql<boolean>`${db.$count(
      anticheatAlert,
      and(
        eq(anticheatAlert.steamId, steamId),
        inArray(anticheatAlert.serverId, servers),
        gte(
          anticheatAlert.occurredAt,
          new Date(Date.now() - alertWindowDays * DAY_MS)
        )
      )
    )} >= ${alertCount}`,
    watched: exists(
      db
        .select({ one: sql`1` })
        .from(watchedPlayer)
        .where(
          and(
            eq(watchedPlayer.organizationId, organizationId),
            eq(watchedPlayer.steamId, steamId)
          )
        )
    ),
  }
}

export const computeFlags = async (
  db: DbClient,
  organizationId: string,
  steamIds: string[]
): Promise<Map<string, PlayerFlag[]>> => {
  if (steamIds.length === 0) return new Map()
  const conditions = flagConditions(
    db,
    organizationId,
    await loadFlagSettings(db, organizationId),
    sql`ids.steam_id`
  )
  const rows = await db
    .select({ steamId: sql<string>`ids.steam_id`, ...conditions })
    .from(
      sql`unnest(array[${sql.join(
        steamIds.map((id) => {
          return sql`${id}`
        }),
        sql`, `
      )}]::text[]) as ids(steam_id)`
    )
  return new Map(
    rows.map(({ steamId, ...raised }) => {
      return [
        steamId,
        PlayerFlag.options.filter((flag) => {
          return raised[flag]
        }),
      ]
    })
  )
}
