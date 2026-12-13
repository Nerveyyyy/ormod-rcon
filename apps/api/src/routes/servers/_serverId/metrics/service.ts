import type { z } from 'zod'
import type { Handler } from '../../../../app.js'
import { assertServer } from '../../../../lib/assert-server.js'
import { layout, retentionOf, seriesKey } from '../../../../rcon/timeseries.js'
import type { ServerParams } from '../../schemas.js'
import type { MetricsQuery, MetricsResponse } from './schemas.js'

const MAX_POINTS = 1_000

export const getMetrics: Handler<{
  params: typeof ServerParams
  querystring: typeof MetricsQuery
  response: { 200: typeof MetricsResponse }
}> = async (request) => {
  const { redis, config } = request.server
  const { serverId } = request.params
  const { metric, from, to } = request.query

  await assertServer(request.server, request.organizationId!, serverId)

  // finest tier reaching back to from in MAX_POINTS, else the coarsest
  const tiers = layout(retentionOf(config)).filter((tier) => {
    return tier.source === metric
  })
  const { bucketMs } =
    tiers.find(({ bucketMs, retentionMs }) => {
      const reaches = retentionMs === 0 || Date.now() - retentionMs <= from
      return reaches && to - from <= bucketMs * MAX_POINTS
    }) ?? tiers.at(-1)!

  const result: z.infer<typeof MetricsResponse> = { bucketMs }
  for (const tier of tiers) {
    if (tier.bucketMs !== bucketMs) continue
    // LATEST adds the bucket that is still filling
    const rows = (await redis.call(
      'TS.RANGE',
      seriesKey(serverId, tier.metric),
      from,
      to,
      'LATEST'
    )) as [number, string][]
    result[tier.aggregation] = rows.map(([t, value]) => {
      return [t, Number(value)]
    })
  }
  return result
}
