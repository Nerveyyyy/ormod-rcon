import { z } from 'zod'
import { listQuery, Page, PgText } from '#lib/schemas.js'
import { SteamIdParams } from '#routes/players/schemas.js'

export const ListPlayerHitsQuery = listQuery({
  sort: ['occurredAt'],
  defaultSort: 'occurredAt',
  defaultOrder: 'desc',
  filters: { serverId: PgText.optional() },
}).omit({ q: true })

export const PlayerHit = z.object({
  id: z.string(),
  serverId: z.string(),
  occurredAt: z.iso.datetime(),
  eventId: z.string().nullable(),
  bulletId: z.number().nullable(),
  shooterSteamId: z.string().nullable(),
  shooter: z.string().nullable(),
  weapon: z.string().nullable(),
  shooterX: z.number().nullable(),
  shooterY: z.number().nullable(),
  shooterZ: z.number().nullable(),
  shooterLookX: z.number().nullable(),
  shooterLookY: z.number().nullable(),
  shooterLookZ: z.number().nullable(),
  targetSteamId: z.string().nullable(),
  target: z.string().nullable(),
  targetX: z.number().nullable(),
  targetY: z.number().nullable(),
  targetZ: z.number().nullable(),
  hitLocation: z.string().nullable(),
  bulletType: z.string().nullable(),
  distance: z.number(),
  penetration: z.number(),
  // -1 when the server never confirmed a client's hit
  oldHp: z.number(),
  newHp: z.number(),
  inferred: z.boolean(),
})

export const PlayerHitPage = Page(PlayerHit)

export const listPlayerHitsSchema = {
  params: SteamIdParams,
  querystring: ListPlayerHitsQuery,
  response: { 200: PlayerHitPage },
}
