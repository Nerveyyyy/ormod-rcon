import { assertServer } from '../../../../lib/assert-server.js'
import type { Handler } from '../../../../lib/server.js'
import { layout, retentionOf, seriesKey } from '../../../../rcon/timeseries.js'
import type { getServerMetricsSchema, MetricsResponse } from './schemas.js'

const MAX_POINTS = 1_000

export const getServerMetrics: Handler<typeof getServerMetricsSchema> = async (
  request
) => {
  const { db, redis, config } = request.server
  const { serverId } = request.params
  const { metric, from, to } = request.query

  await assertServer(db, request.member.organizationId, serverId)

  // finest tier reaching back to from in MAX_POINTS, else the coarsest
  const tiers = layout(retentionOf(config)).filter((tier) => {
    return tier.source === metric
  })
  const { bucketMs } =
    tiers.find(({ bucketMs, retentionMs }) => {
      const reaches = retentionMs === 0 || Date.now() - retentionMs <= from
      return reaches && to - from <= bucketMs * MAX_POINTS
    }) ?? tiers.at(-1)!

  const result: MetricsResponse = { bucketMs }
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
