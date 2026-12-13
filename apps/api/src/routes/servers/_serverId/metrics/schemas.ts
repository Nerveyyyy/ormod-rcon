import { z } from 'zod'
import { HOUR_MS, METRICS } from '../../../../lib/schemas.js'
import { ServerParams } from '../../schemas.js'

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
    return { metric, from: from ?? end - HOUR_MS, to: end }
  })
  .refine(
    ({ from, to }) => {
      return to > from
    },
    { message: 'to must be after from' }
  )

const Points = z.array(z.tuple([z.number(), z.number()]))

export const MetricsResponse = z.object({
  bucketMs: z.number(),
  avg: Points.optional(),
  max: Points.optional(),
})

export type MetricsResponse = z.output<typeof MetricsResponse>

export const getServerMetricsSchema = {
  params: ServerParams,
  querystring: MetricsQuery,
  response: { 200: MetricsResponse },
}
