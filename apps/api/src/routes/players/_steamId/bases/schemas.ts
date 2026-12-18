import { z } from 'zod'
import { listQuery, Page, PgText } from '#lib/schemas.js'
import { SteamIdParams } from '#routes/players/schemas.js'

export const ListPlayerBasesQuery = listQuery({
  sort: ['lastSeenAt'],
  defaultSort: 'lastSeenAt',
  defaultOrder: 'desc',
  filters: { serverId: PgText.optional() },
}).omit({ q: true })

export const BaseAuth = z.object({
  steamId: z.string(),
  name: z.string().nullable(),
  owner: z.boolean(),
  inferred: z.boolean(),
  authorizedAt: z.iso.datetime(),
  removedAt: z.iso.datetime().nullable(),
  removeReason: z.enum(['cleared', 'destroyed', 'missing']).nullable(),
})

export const PlayerBase = z.object({
  id: z.string(),
  serverId: z.string(),
  gameBaseId: z.number(),
  x: z.number(),
  y: z.number(),
  z: z.number(),
  poi: z.boolean(),
  active: z.boolean().nullable(),
  teamAllowed: z.boolean().nullable(),
  firstSeenAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
  clearedAt: z.iso.datetime().nullable(),
  clearReason: z.enum(['cleared', 'destroyed', 'missing']).nullable(),
  auths: z.array(BaseAuth),
})

export const PlayerBasePage = Page(PlayerBase)

export const listPlayerBasesSchema = {
  params: SteamIdParams,
  querystring: ListPlayerBasesQuery,
  response: { 200: PlayerBasePage },
}
