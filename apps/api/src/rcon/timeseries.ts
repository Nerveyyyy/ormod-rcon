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

export const METRICS = ['frames', 'cpu', 'save', ...INFO_METRICS] as const

type Metric = (typeof METRICS)[number]

export const INFO_INTERVAL_MS = 5_000

export const seriesKey = (serverId: string, metric: string): string => {
  return `ts:${serverId}:${metric}`
}

interface Series {
  metric: string
  // the raw series this one compacts, itself for a raw series
  source: Metric
  // a raw frameMaxMs sample is already a max
  aggregation: 'avg' | 'max'
  // sample interval, 0 for a series written on events
  bucketMs: number
  // 0 keeps a series forever
  retentionMs: number
}

// raw series and their compactions, finest first
export const layout = (retention: Retention): Series[] => {
  const frameTiers = [
    { name: '100ms', bucketMs: 100, retentionMs: retention.fineHours * HOUR },
    { name: '500ms', bucketMs: 500, retentionMs: DAY },
    { name: '1s', bucketMs: 1_000, retentionMs: DAY },
    { name: '1m', bucketMs: 60_000, retentionMs: 30 * DAY },
    { name: '1h', bucketMs: HOUR, retentionMs: 0 },
  ]
  // the 1m and 1h tiers
  const infoTiers = frameTiers.slice(-2)
  const series: Series[] = []

  const raw = (metric: Metric, bucketMs: number, retentionMs: number) => {
    const aggregation = metric === 'frameMaxMs' ? 'max' : 'avg'
    series.push({ metric, source: metric, aggregation, bucketMs, retentionMs })
  }
  const compact = (
    source: Metric,
    aggregation: Series['aggregation'],
    tiers: typeof frameTiers
  ) => {
    for (const { name, bucketMs, retentionMs } of tiers) {
      const metric = `${source}:${aggregation}:${name}`
      series.push({ metric, source, aggregation, bucketMs, retentionMs })
    }
  }
  raw('frames', 1_000 / 120, retention.rawHours * HOUR)
  raw('cpu', 1_000, DAY)
  raw('save', 0, 30 * DAY)
  compact('frames', 'max', frameTiers)
  compact('frames', 'avg', frameTiers)
  for (const metric of INFO_METRICS) {
    raw(metric, INFO_INTERVAL_MS, DAY)
    compact(metric, metric === 'frameMaxMs' ? 'max' : 'avg', infoTiers)
  }
  return series
}

export const ensureSeries = async (
  redis: Redis,
  serverId: string,
  retention: Retention
): Promise<void> => {
  const pipeline = redis.pipeline()

  for (const series of layout(retention)) {
    const { metric, source, aggregation, bucketMs, retentionMs } = series
    const key = seriesKey(serverId, metric)
    pipeline.call(
      'TS.CREATE',
      key,
      'RETENTION',
      retentionMs,
      ...(metric === 'frames' ? ['DUPLICATE_POLICY', 'MAX'] : []),
      'LABELS',
      'serverId',
      serverId,
      'metric',
      metric
    )
    // applies a changed env retention to a series that already exists
    pipeline.call('TS.ALTER', key, 'RETENTION', retentionMs)
    if (metric !== source) {
      pipeline.call(
        'TS.CREATERULE',
        seriesKey(serverId, source),
        key,
        'AGGREGATION',
        aggregation,
        bucketMs
      )
    }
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
  const series = layout(retention)
  await redis.del(
    ...series.map(({ metric }) => {
      return seriesKey(serverId, metric)
    })
  )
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
