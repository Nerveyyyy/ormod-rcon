import type { Redis } from '@ormod/redis'
import type { FastifyInstance } from 'fastify'
import type { Events, ServerInfo } from 'ormod-rcon'

const HOUR = 3_600_000
const DAY = 24 * HOUR

export interface Retention {
  rawHours: number
  fineHours: number
}

export const retentionOf = (
  config: Pick<
    FastifyInstance['config'],
    'METRICS_RAW_RETENTION_HOURS' | 'METRICS_FINE_RETENTION_HOURS'
  >
): Retention => {
  return {
    rawHours: config.METRICS_RAW_RETENTION_HOURS,
    fineHours: config.METRICS_FINE_RETENTION_HOURS,
  }
}

export const INFO_METRICS = [
  'players',
  'connections',
  'fps',
  'frameMs',
  'frameMaxMs',
  'memory',
  'monoHeap',
  'totalAllocated',
  'gcCount',
  'entities',
  'networkObjects',
  'robots',
  'vehicles',
] as const satisfies readonly (keyof ServerInfo)[]

export const seriesKey = (serverId: string, metric: string): string => {
  return `ts:${serverId}:${metric}`
}

interface Series {
  metric: string
  retentionMs: number
  duplicatePolicy?: 'MAX'
}

interface Rule {
  source: string
  target: string
  aggregation: 'avg' | 'max'
  bucketMs: number
}

// retentionMs 0 keeps a series forever
const layout = (retention: Retention) => {
  const frameTiers = [
    { name: '100ms', bucketMs: 100, retentionMs: retention.fineHours * HOUR },
    { name: '500ms', bucketMs: 500, retentionMs: DAY },
    { name: '1s', bucketMs: 1_000, retentionMs: DAY },
    { name: '1m', bucketMs: 60_000, retentionMs: 30 * DAY },
    { name: '1h', bucketMs: HOUR, retentionMs: 0 },
  ]
  // the 1m and 1h tiers
  const infoTiers = frameTiers.slice(-2)

  const series: Series[] = [
    {
      metric: 'frames',
      retentionMs: retention.rawHours * HOUR,
      duplicatePolicy: 'MAX',
    },
    { metric: 'cpu', retentionMs: DAY },
    { metric: 'save', retentionMs: 30 * DAY },
    ...INFO_METRICS.map((metric) => ({ metric, retentionMs: DAY })),
  ]
  const rules: Rule[] = []

  const compact = (
    source: string,
    aggregation: Rule['aggregation'],
    tiers: typeof frameTiers
  ) => {
    for (const { name, bucketMs, retentionMs } of tiers) {
      const target = `${source}:${aggregation}:${name}`
      series.push({ metric: target, retentionMs })
      rules.push({ source, target, aggregation, bucketMs })
    }
  }
  compact('frames', 'max', frameTiers)
  compact('frames', 'avg', frameTiers)
  for (const metric of INFO_METRICS) {
    compact(metric, metric === 'frameMaxMs' ? 'max' : 'avg', infoTiers)
  }
  return { series, rules }
}

export const ensureSeries = async (
  redis: Redis,
  serverId: string,
  retention: Retention
): Promise<void> => {
  const { series, rules } = layout(retention)
  const pipeline = redis.pipeline()

  for (const { metric, retentionMs, duplicatePolicy } of series) {
    const key = seriesKey(serverId, metric)
    pipeline.call(
      'TS.CREATE',
      key,
      'RETENTION',
      retentionMs,
      ...(duplicatePolicy ? ['DUPLICATE_POLICY', duplicatePolicy] : []),
      'LABELS',
      'serverId',
      serverId,
      'metric',
      metric
    )
    // applies a changed env retention to a series that already exists
    pipeline.call('TS.ALTER', key, 'RETENTION', retentionMs)
  }
  for (const { source, target, aggregation, bucketMs } of rules) {
    pipeline.call(
      'TS.CREATERULE',
      seriesKey(serverId, source),
      seriesKey(serverId, target),
      'AGGREGATION',
      aggregation,
      bucketMs
    )
  }

  // "already exists" and "already has a rule" are expected on every boot
  const results = (await pipeline.exec()) ?? []
  for (const [error] of results) {
    if (error && !/already/i.test(error.message)) throw error
  }
}

export const deleteSeries = async (
  redis: Redis,
  serverId: string,
  retention: Retention
): Promise<void> => {
  const { series } = layout(retention)
  await redis.del(...series.map(({ metric }) => seriesKey(serverId, metric)))
}

// a frame is stamped when it ends, and the game sends microseconds
export const frameSamples = (
  start: number,
  frames: number[]
): [timestamp: number, ms: number][] => {
  let elapsed = 0
  return frames.map((micros) => {
    elapsed += micros
    return [start + Math.floor(elapsed / 1_000), micros / 1_000]
  })
}

export const writeFrames = async (
  redis: Redis,
  serverId: string,
  event: Pick<Events['server.frames'], 'start' | 'cpu' | 'frames'>
): Promise<void> => {
  const frames = seriesKey(serverId, 'frames')
  await redis.call(
    'TS.MADD',
    ...frameSamples(event.start, event.frames).flatMap(([timestamp, ms]) => {
      return [frames, String(timestamp), String(ms)]
    }),
    seriesKey(serverId, 'cpu'),
    String(event.start),
    String(event.cpu)
  )
}

export const writeInfo = async (
  redis: Redis,
  serverId: string,
  info: Pick<ServerInfo, (typeof INFO_METRICS)[number]>,
  timestamp: number
): Promise<void> => {
  await redis.call(
    'TS.MADD',
    ...INFO_METRICS.flatMap((metric) => {
      return [
        seriesKey(serverId, metric),
        String(timestamp),
        String(info[metric]),
      ]
    })
  )
}

export const writeSave = async (
  redis: Redis,
  serverId: string,
  timestamp: number,
  durationMs: number
): Promise<void> => {
  await redis.call(
    'TS.ADD',
    seriesKey(serverId, 'save'),
    String(timestamp),
    String(durationMs)
  )
}
