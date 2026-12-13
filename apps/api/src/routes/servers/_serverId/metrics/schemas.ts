import { z } from 'zod'
import { METRICS } from '../../../../rcon/timeseries.js'

const HOUR = 3_600_000

const Time = z.coerce.number().int()

// from defaults to an hour before to, and to to now
export const MetricsQuery = z
  .object({
    metric: z.enum(METRICS),
    from: Time.optional(),
    to: Time.optional(),
  })
  .transform(({ metric, from, to }) => {
    const end = to ?? Date.now()
    return { metric, from: from ?? end - HOUR, to: end }
  })
  .refine(({ from, to }) => to > from, { message: 'to must be after from' })

const Points = z.array(z.tuple([z.number(), z.number()]))

export const MetricsResponse = z.object({
  bucketMs: z.number(),
  avg: Points.optional(),
  max: Points.optional(),
})
