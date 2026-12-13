import type { DbClient } from '@ormod/database'
import {
  and,
  anticheatAlert,
  ban,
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
import type { PlayerFlag } from './schemas.js'
import { DAY_MS, FlagSettings } from './schemas.js'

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

export const computeFlags = async (
  db: DbClient,
  organizationId: string,
  steamIds: string[]
): Promise<Map<string, PlayerFlag[]>> => {
  const flags = new Map<string, Set<PlayerFlag>>(
    steamIds.map((steamId) => {
      return [steamId, new Set()]
    })
  )
  if (steamIds.length === 0) return new Map()
  const raise = (steamId: string, flag: PlayerFlag) => {
    flags.get(steamId)?.add(flag)
  }
  const { newAccountDays, alertCount, alertWindowDays } =
    await loadFlagSettings(db, organizationId)
  const now = Date.now()
  const servers = orgServers(db, organizationId)

  const profiles = await db
    .select()
    .from(steamProfile)
    .where(inArray(steamProfile.steamId, steamIds))
  for (const profile of profiles) {
    const created = profile.accountCreatedAt?.getTime() ?? 0
    if (created >= now - newAccountDays * DAY_MS) {
      raise(profile.steamId, 'new_account')
    }
    if (profile.profileVisibility === 'private') {
      raise(profile.steamId, 'private_profile')
    }
    if (
      profile.vacBanned ||
      (profile.vacBanCount ?? 0) > 0 ||
      (profile.gameBanCount ?? 0) > 0
    ) {
      raise(profile.steamId, 'game_bans')
    }
  }

  const used = await db
    .select({
      steamId: playerSession.steamId,
      ip: sql<string>`${playerSession.ip}`,
    })
    .from(playerSession)
    .where(
      and(
        inArray(playerSession.steamId, steamIds),
        inArray(playerSession.serverId, servers),
        sql`${playerSession.ip} is not null`
      )
    )
    .groupBy(playerSession.steamId, playerSession.ip)
    .orderBy(sql`max(${playerSession.joinedAt}) desc`)
  if (used.length > 0) {
    const latest = new Map<string, string>()
    for (const { steamId, ip } of used) {
      if (!latest.has(steamId)) latest.set(steamId, ip)
    }
    const risky = await db
      .select({ ip: ipInfo.ip })
      .from(ipInfo)
      .where(
        and(
          inArray(ipInfo.ip, [...latest.values()]),
          sql`(${ipInfo.proxy} or ${ipInfo.hosting})`
        )
      )
    const riskyIps = new Set(
      risky.map(({ ip }) => {
        return ip
      })
    )
    for (const [steamId, ip] of latest) {
      if (riskyIps.has(ip)) raise(steamId, 'vpn')
    }

    const banned = await db
      .selectDistinct({
        ip: sql<string>`${playerSession.ip}`,
        steamId: ban.steamId,
      })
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
          inArray(playerSession.ip, [
            ...new Set(
              used.map(({ ip }) => {
                return ip
              })
            ),
          ]),
          inArray(playerSession.serverId, servers)
        )
      )
    for (const { steamId, ip } of used) {
      const shared = banned.some((entry) => {
        return entry.ip === ip && entry.steamId !== steamId
      })
      if (shared) raise(steamId, 'shared_ip_with_banned')
    }
  }

  const alerts = await db
    .select({
      steamId: anticheatAlert.steamId,
      total: sql<number>`count(*)::int`,
    })
    .from(anticheatAlert)
    .where(
      and(
        inArray(anticheatAlert.steamId, steamIds),
        inArray(anticheatAlert.serverId, servers),
        gte(anticheatAlert.occurredAt, new Date(now - alertWindowDays * DAY_MS))
      )
    )
    .groupBy(anticheatAlert.steamId)
  for (const { steamId, total } of alerts) {
    if (total >= alertCount) raise(steamId, 'anticheat')
  }

  const watched = await db
    .select({ steamId: watchedPlayer.steamId })
    .from(watchedPlayer)
    .where(
      and(
        eq(watchedPlayer.organizationId, organizationId),
        inArray(watchedPlayer.steamId, steamIds)
      )
    )
  for (const { steamId } of watched) raise(steamId, 'watched')

  return new Map(
    [...flags].map(([steamId, set]) => {
      return [steamId, [...set]]
    })
  )
}
