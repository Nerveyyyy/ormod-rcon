import { z } from 'zod'
import { DAY_MS, SteamId } from '#lib/schemas.js'
import { ServerParams } from '#routes/servers/schemas.js'

const Time = z.coerce.number().int()

// from defaults to 30 minutes before to, and to to now
export const MovementQuery = z
  .object({ from: Time.optional(), to: Time.optional() })
  .transform(({ from, to }) => {
    const end = to ?? Date.now()
    return { from: from ?? end - 1_800_000, to: end }
  })
  .refine(
    ({ from, to }) => {
      return to > from && to - from <= DAY_MS
    },
    { message: 'the span must be positive and at most 24 hours' }
  )

export const MovementResponse = z.object({
  seed: z.string().nullable(),
  players: z.array(z.object({ steamId: SteamId, name: z.string() })),
  frames: z.array(
    z.object({
      at: z.number(),
      players: z.array(z.int()),
      x: z.array(z.int()),
      z: z.array(z.int()),
    })
  ),
  deaths: z.array(
    z.object({
      id: z.string(),
      at: z.number(),
      player: z.int(),
      killer: z.int().nullable(),
      killerName: z.string().nullable(),
      weapon: z.string().nullable(),
      cause: z.string(),
      distance: z.number().nullable(),
      headshot: z.boolean(),
      x: z.number(),
      z: z.number(),
    })
  ),
})

export type MovementResponse = z.output<typeof MovementResponse>

export const getServerMovementSchema = {
  params: ServerParams,
  querystring: MovementQuery,
  response: { 200: MovementResponse },
}
