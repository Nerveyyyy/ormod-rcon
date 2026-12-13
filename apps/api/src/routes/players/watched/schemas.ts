import { z } from 'zod'
import { listQuery, NoContent, Page, PgText, SteamId } from '#lib/schemas.js'
import { ServerIds } from '#routes/servers/schemas.js'
import { SteamIdParams } from '../schemas.js'

const WatchFields = {
  reason: PgText.trim().min(1).max(500),
  // empty means every server of the community
  serverIds: ServerIds,
}

export const WatchBody = z.object({
  steamId: SteamId,
  reason: WatchFields.reason,
  serverIds: WatchFields.serverIds.default([]),
})

export const UpdateWatchBody = z.object(WatchFields).partial()

export const WatchedPlayer = z.object({
  steamId: z.string(),
  reason: z.string(),
  serverIds: z.array(z.string()),
  addedByUserId: z.string().nullable(),
  createdAt: z.iso.datetime(),
})

export const ListWatchedQuery = listQuery({
  sort: ['createdAt', 'steamId'],
  defaultSort: 'createdAt',
  defaultOrder: 'desc',
  filters: {},
})

export const WatchedPage = Page(WatchedPlayer)

export const listWatchedPlayersSchema = {
  querystring: ListWatchedQuery,
  response: { 200: WatchedPage },
}

export const getWatchedPlayerSchema = {
  params: SteamIdParams,
  response: { 200: WatchedPlayer },
}

export const watchPlayerSchema = {
  body: WatchBody,
  response: { 201: WatchedPlayer },
}

export const updateWatchedPlayerSchema = {
  params: SteamIdParams,
  body: UpdateWatchBody,
  response: { 200: WatchedPlayer },
}

export const unwatchPlayerSchema = {
  params: SteamIdParams,
  response: { 204: NoContent },
}
