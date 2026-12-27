import { z } from 'zod'
import { DAY_MS, PgText, SteamId } from '#lib/schemas.js'
import { ServerIds } from '../servers/schemas.js'

const Time = z.coerce.number().int()

export const HeatKind = z.enum(['deaths', 'visitors', 'time'])

export type HeatKind = z.output<typeof HeatKind>

export const DeathBy = z.enum(['player', 'machine', 'self', 'world'])

export type DeathBy = z.output<typeof DeathBy>

// from defaults to 24 hours before to, and to to now
export const HeatQuery = z
  .object({
    kind: HeatKind,
    serverIds: z
      .union([
        PgText.transform((id) => {
          return [id]
        }),
        ServerIds,
      ])
      .optional(),
    from: Time.optional(),
    to: Time.optional(),
    steamId: SteamId.optional(),
    // false leaves out each player's longest stay, only for time
    longestStays: z.stringbool().default(true),
    // only for deaths
    by: DeathBy.optional(),
  })
  .transform(({ from, to, ...rest }) => {
    const end = to ?? Date.now()
    return { ...rest, from: from ?? end - DAY_MS, to: end }
  })
  .refine(
    ({ from, to }) => {
      return to > from && to - from <= 31 * DAY_MS
    },
    { message: 'the span must be positive and at most 31 days' }
  )

const Reason = z.object({
  // the same number as in cells
  cell: z.int(),
  by: DeathBy,
  what: z.string(),
  count: z.int(),
})

export const HeatResponse = z.object({
  seed: z.string().nullable(),
  // how many servers were counted
  servers: z.int(),
  // one saved position in this many was counted, 1 is all of them
  every: z.int(),
  // the side of a square in metres
  cell: z.int(),
  cols: z.int(),
  // z * cols + x, from the south-west corner
  cells: z.array(z.int()),
  // deaths, different players or seconds
  values: z.array(z.number()),
  total: z.number(),
  // what longestStays=false left out, null when nothing was asked
  hidden: z.object({ players: z.int(), seconds: z.number() }).nullable(),
  // deaths per square and reason. They ignore the by filter
  reasons: z.array(Reason),
  places: z.array(
    z.object({
      x: z.number(),
      z: z.number(),
      value: z.number(),
      // median seconds a player spent there, visitors only
      stay: z.number().nullable(),
    })
  ),
})

export type HeatResponse = z.output<typeof HeatResponse>

export const getHeatSchema = {
  querystring: HeatQuery,
  response: { 200: HeatResponse },
}
