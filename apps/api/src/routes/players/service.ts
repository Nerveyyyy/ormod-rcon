import { serversWhere } from '@ormod/auth'
import type { DbClient, SQL } from '@ormod/database'
import {
  and,
  anticheatAlert,
  ban,
  banServer,
  chatMessage,
  desc,
  eq,
  gt,
  ilike,
  inArray,
  ipInfo,
  isNull,
  not,
  or,
  player,
  playerDeath,
  playerSession,
  server,
  sql,
  steamProfile,
} from '@ormod/database'
import { assertServer, orgServers } from '#lib/assert-server.js'
import { PlayerNotFound } from '#lib/errors.js'
import { escapeLike, paginate } from '#lib/paginate.js'
import {
  computeFlags,
  flagConditions,
  loadFlagSettings,
} from '#lib/player-flags.js'
import { hasPublicIp } from '#lib/public-ip.js'
import type { Handler } from '#lib/server.js'
import { toWire } from '#lib/wire.js'
import type {
  countPlayersSchema,
  getPlayerSchema,
  listPlayersSchema,
} from './schemas.js'

const toSteamProfile = (row: typeof steamProfile.$inferSelect) => {
  return {
    accountCreatedAt: row.accountCreatedAt?.toISOString() ?? null,
    profileVisibility: row.profileVisibility,
    vacBanned: row.vacBanned,
    vacBanCount: row.vacBanCount,
    gameBanCount: row.gameBanCount,
    communityBanned: row.communityBanned,
    economyBan: row.economyBan,
    lastBanAt: row.lastBanAt?.toISOString() ?? null,
  }
}

const toIpInfo = (row: typeof ipInfo.$inferSelect) => {
  return {
    country: row.country,
    countryCode: row.countryCode,
    region: row.region,
    city: row.city,
    isp: row.isp,
    org: row.org,
    asn: row.asn,
    proxy: row.proxy,
    hosting: row.hosting,
    mobile: row.mobile,
  }
}

const hasSession = (
  db: DbClient,
  organizationId: string,
  where: SQL | undefined
) => {
  return sql<boolean>`exists (${db
    .select({ one: sql`1` })
    .from(playerSession)
    .where(
      and(
        eq(playerSession.steamId, player.steamId),
        inArray(playerSession.serverId, orgServers(db, organizationId)),
        where
      )
    )})`
}

const playerColumns = {
  steamId: player.steamId,
  name: player.name,
  firstSeenAt: player.firstSeenAt,
  lastSeenAt: player.lastSeenAt,
}

// the open sessions on servers the caller can read, by player
const onlineServers = async (
  db: DbClient,
  organizationId: string,
  visible: string[] | null,
  steamIds: string[]
): Promise<Map<string, string[]>> => {
  const rows = await db
    .select({
      steamId: playerSession.steamId,
      serverId: playerSession.serverId,
    })
    .from(playerSession)
    .where(
      and(
        inArray(playerSession.steamId, steamIds),
        isNull(playerSession.leftAt),
        inArray(playerSession.serverId, orgServers(db, organizationId)),
        visible ? inArray(playerSession.serverId, visible) : undefined
      )
    )
  const byPlayer = new Map<string, string[]>()
  for (const { steamId, serverId } of rows) {
    byPlayer.set(steamId, [...(byPlayer.get(steamId) ?? []), serverId])
  }
  return byPlayer
}

export const listPlayers: Handler<typeof listPlayersSchema> = async (
  request
) => {
  const { db } = request.server
  const { organizationId, grants } = request.member
  const visible = serversWhere(grants, { server: ['read'] })
  const { q, flag, online, serverId } = request.query
  const text = q && escapeLike(q)
  if (serverId) await assertServer(db, organizationId, serverId)
  const flags =
    flag &&
    flagConditions(
      db,
      organizationId,
      await loadFlagSettings(db, organizationId),
      player.steamId
    )
  const onServer = serverId ? eq(playerSession.serverId, serverId) : undefined
  const present = hasSession(
    db,
    organizationId,
    and(
      onServer,
      visible ? inArray(playerSession.serverId, visible) : undefined,
      online === undefined ? undefined : isNull(playerSession.leftAt)
    )
  )

  const page = await paginate(
    request.query,
    {
      sortColumns: {
        lastSeenAt: player.lastSeenAt,
        firstSeenAt: player.firstSeenAt,
        name: player.name,
      },
      idColumn: player.id,
      where: and(
        eq(player.organizationId, organizationId),
        q
          ? or(
              ilike(player.name, `%${text}%`),
              ilike(player.steamId, `${text}%`),
              hasSession(
                db,
                organizationId,
                or(
                  ilike(playerSession.name, `%${text}%`),
                  eq(playerSession.ip, q)
                )
              )
            )
          : undefined,
        flags
          ? or(
              ...flag.map((name) => {
                return flags[name]
              })
            )
          : undefined,
        online === false ? not(present) : undefined,
        online === false || (online === undefined && !serverId)
          ? undefined
          : present
      ),
    },
    ({ where, orderBy, limit }) => {
      return db
        .select({ id: player.id, ...playerColumns })
        .from(player)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )

  const steamIds = page.items.map((row) => {
    return row.steamId
  })
  const [flagged, onlineIds] = await Promise.all([
    computeFlags(db, organizationId, steamIds),
    onlineServers(db, organizationId, visible, steamIds),
  ])
  return {
    items: page.items.map((row) => {
      const onlineServerIds = onlineIds.get(row.steamId) ?? []
      return {
        ...toWire(row),
        online: onlineServerIds.length > 0,
        onlineServerIds,
        flags: flagged.get(row.steamId) ?? [],
      }
    }),
    nextCursor: page.nextCursor,
  }
}

export const countPlayers: Handler<typeof countPlayersSchema> = async (
  request
) => {
  const { db } = request.server
  const { organizationId } = request.member
  return {
    count: await db.$count(player, eq(player.organizationId, organizationId)),
  }
}

export const getPlayer: Handler<typeof getPlayerSchema> = async (request) => {
  const { db } = request.server
  const { organizationId, grants } = request.member
  const { steamId } = request.params
  const servers = orgServers(db, organizationId)
  const playedHere = and(
    eq(playerSession.steamId, steamId),
    inArray(playerSession.serverId, servers)
  )
  const firstSeenAt = sql<Date>`min(${playerSession.joinedAt})`.mapWith(
    playerSession.joinedAt
  )
  const lastSeenAt = sql<Date>`max(${playerSession.joinedAt})`.mapWith(
    playerSession.joinedAt
  )

  const [row] = await db
    .select({
      ...playerColumns,
      counts: {
        sessions: db.$count(playerSession, playedHere),
        kills: db.$count(
          playerDeath,
          and(
            eq(playerDeath.killerSteamId, steamId),
            inArray(playerDeath.serverId, servers)
          )
        ),
        deaths: db.$count(
          playerDeath,
          and(
            eq(playerDeath.steamId, steamId),
            inArray(playerDeath.serverId, servers)
          )
        ),
        chatMessages: db.$count(
          chatMessage,
          and(
            eq(chatMessage.steamId, steamId),
            inArray(chatMessage.serverId, servers)
          )
        ),
        anticheatAlerts: db.$count(
          anticheatAlert,
          and(
            eq(anticheatAlert.steamId, steamId),
            inArray(anticheatAlert.serverId, servers)
          )
        ),
      },
    })
    .from(player)
    .where(
      and(
        eq(player.organizationId, organizationId),
        eq(player.steamId, steamId)
      )
    )
  if (!row) throw new PlayerNotFound()

  const [flagged, onlineIds, sessions, names, ips, [profile], bans] =
    await Promise.all([
      computeFlags(db, organizationId, [steamId]),
      onlineServers(
        db,
        organizationId,
        serversWhere(grants, { server: ['read'] }),
        [steamId]
      ),
      db
        .select({
          id: playerSession.id,
          serverId: playerSession.serverId,
          serverName: server.name,
          name: playerSession.name,
          ip: sql<
            string | null
          >`case when ${hasPublicIp} then ${playerSession.ip} end`,
          joinedAt: playerSession.joinedAt,
          leftAt: playerSession.leftAt,
          leaveReason: playerSession.leaveReason,
          ownerSteamId: playerSession.ownerSteamId,
          inferred: playerSession.inferred,
        })
        .from(playerSession)
        .innerJoin(server, eq(server.id, playerSession.serverId))
        .where(
          and(
            eq(playerSession.steamId, steamId),
            eq(server.organizationId, organizationId)
          )
        )
        .orderBy(desc(playerSession.joinedAt))
        .limit(50),
      db
        .select({ name: playerSession.name, firstSeenAt, lastSeenAt })
        .from(playerSession)
        .where(playedHere)
        .groupBy(playerSession.name)
        .orderBy(desc(lastSeenAt)),
      db
        .select({
          ip: sql<string>`${playerSession.ip}`,
          firstSeenAt,
          lastSeenAt,
        })
        .from(playerSession)
        .where(and(playedHere, hasPublicIp))
        .groupBy(playerSession.ip)
        .orderBy(desc(lastSeenAt)),
      db.select().from(steamProfile).where(eq(steamProfile.steamId, steamId)),
      db
        .select({
          id: ban.id,
          type: ban.type,
          reason: ban.reason,
          scope: ban.scope,
          source: ban.source,
          // drizzle drops the table from columns here, and ban_server has an id too
          servers: sql<
            { serverId: string; status: 'active' | 'lifted' }[]
          >`coalesce((select json_agg(json_build_object('serverId', ${banServer.serverId}, 'status', case when ${banServer.liftedAt} is null then 'active' else 'lifted' end) order by ${banServer.bannedAt}) from ${banServer} where ${banServer.banId} = "ban"."id"), '[]')`,
          expiresAt: ban.expiresAt,
          createdAt: ban.createdAt,
        })
        .from(ban)
        .where(
          and(
            eq(ban.organizationId, organizationId),
            eq(ban.steamId, steamId),
            isNull(ban.liftedAt),
            or(isNull(ban.expiresAt), gt(ban.expiresAt, new Date()))
          )
        ),
    ])
  const infos = await db
    .select()
    .from(ipInfo)
    .where(
      inArray(
        ipInfo.ip,
        ips.map(({ ip }) => {
          return ip
        })
      )
    )

  const onlineServerIds = onlineIds.get(steamId) ?? []
  return {
    ...toWire(row),
    online: onlineServerIds.length > 0,
    onlineServerIds,
    flags: flagged.get(steamId) ?? [],
    sessions: sessions.map(toWire),
    names: names.map(toWire),
    ips: ips.map((entry) => {
      const info = infos.find(({ ip }) => {
        return ip === entry.ip
      })
      return { ...toWire(entry), info: info ? toIpInfo(info) : null }
    }),
    steamProfile: profile ? toSteamProfile(profile) : null,
    bans: bans.map(toWire),
  }
}
