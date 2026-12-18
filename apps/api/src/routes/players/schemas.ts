import { z } from 'zod'
import { listQuery, Page, PgText, PlayerFlag, SteamId } from '#lib/schemas.js'
import { Ban } from '../bans/schemas.js'

export const SteamIdParams = z.object({ steamId: SteamId })

export const ListPlayersQuery = listQuery({
  sort: ['lastSeenAt', 'firstSeenAt', 'name'],
  defaultSort: 'lastSeenAt',
  defaultOrder: 'desc',
  filters: {
    // one flag or several, a player matches when any of them applies
    flag: z
      .union([
        PlayerFlag.transform((flag) => {
          return [flag]
        }),
        z.array(PlayerFlag),
      ])
      .optional(),
    online: z.stringbool().optional(),
    serverId: PgText.optional(),
  },
})

export const Player = z.object({
  steamId: z.string(),
  name: z.string(),
  firstSeenAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
  online: z.boolean(),
  onlineServerIds: z.array(z.string()),
  flags: z.array(PlayerFlag),
})

export const PlayerPage = Page(Player)

const Seen = z.object({
  firstSeenAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
})

export const PlayerProfile = Player.extend({
  counts: z.object({
    sessions: z.int(),
    kills: z.int(),
    deaths: z.int(),
    chatMessages: z.int(),
    anticheatAlerts: z.int(),
  }),
  sessions: z.array(
    z.object({
      id: z.string(),
      serverId: z.string(),
      serverName: z.string(),
      name: z.string(),
      ip: z.string().nullable(),
      joinedAt: z.iso.datetime(),
      leftAt: z.iso.datetime().nullable(),
      leaveReason: z.string().nullable(),
      ownerSteamId: z.string().nullable(),
      inferred: z.boolean(),
    })
  ),
  names: z.array(Seen.extend({ name: z.string() })),
  ips: z.array(
    Seen.extend({
      ip: z.string(),
      info: z
        .object({
          country: z.string().nullable(),
          countryCode: z.string().nullable(),
          region: z.string().nullable(),
          city: z.string().nullable(),
          isp: z.string().nullable(),
          org: z.string().nullable(),
          asn: z.string().nullable(),
          proxy: z.boolean().nullable(),
          hosting: z.boolean().nullable(),
          mobile: z.boolean().nullable(),
        })
        .nullable(),
    })
  ),
  steamProfile: z
    .object({
      accountCreatedAt: z.iso.datetime().nullable(),
      profileVisibility: z.string().nullable(),
      vacBanned: z.boolean().nullable(),
      vacBanCount: z.int().nullable(),
      gameBanCount: z.int().nullable(),
      communityBanned: z.boolean().nullable(),
      economyBan: z.string().nullable(),
      lastBanAt: z.iso.datetime().nullable(),
    })
    .nullable(),
  bans: z.array(
    Ban.pick({
      id: true,
      type: true,
      reason: true,
      scope: true,
      source: true,
      createdAt: true,
    }).extend({
      servers: z.array(
        z.object({
          serverId: z.string(),
          status: z.enum(['active', 'lifted']),
        })
      ),
      expiresAt: z.iso.datetime().nullable(),
    })
  ),
})

export const listPlayersSchema = {
  querystring: ListPlayersQuery,
  response: { 200: PlayerPage },
}

export const PlayerCount = z.object({ count: z.int() })

export const countPlayersSchema = {
  response: { 200: PlayerCount },
}

export const getPlayerSchema = {
  params: SteamIdParams,
  response: { 200: PlayerProfile },
}
