import { z } from 'zod'
import { DAY_MS, PgText } from '#lib/schemas.js'

const Time = z.coerce.number().int()

export const HeatKind = z.enum(['deaths', 'visitors', 'time'])

export type HeatKind = z.output<typeof HeatKind>

// from defaults to 24 hours before to, and to to now
export const HeatQuery = z
  .object({
    kind: HeatKind,
    serverId: PgText.optional(),
    from: Time.optional(),
    to: Time.optional(),
  })
  .transform(({ from, to, ...rest }) => {
    const end = to ?? Date.now()
    return { ...rest, from: from ?? end - DAY_MS, to: end }
  })
  .refine(
    ({ from, to }) => {
      return to > from && to - from <= 7 * DAY_MS
    },
    { message: 'the span must be positive and at most 7 days' }
  )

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
  places: z.array(
    z.object({ x: z.number(), z: z.number(), value: z.number() })
  ),
})

export type HeatResponse = z.output<typeof HeatResponse>

export const getHeatSchema = {
  querystring: HeatQuery,
  response: { 200: HeatResponse },
}
