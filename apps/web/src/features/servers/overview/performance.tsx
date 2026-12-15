import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { FilterChip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { LineChart } from '@/components/ui/line-chart'
import { Meter } from '@/components/ui/meter'
import { SectionHeading } from '@/components/ui/section-heading'
import { StateDot } from '@/components/ui/state-dot'
import { m } from '@/paraglide/messages.js'
import { frameHealth } from '../frame-health'
import { metricsQueryOptions } from '../queries'
import type { ServerInfo } from '../use-server-stream'
import { worstOf, worstPer } from '../worst-frame'

export const RANGES = {
  '1h': 3_600_000,
  '6h': 6 * 3_600_000,
} as const

export type Range = keyof typeof RANGES

const HEALTH_LABEL = {
  ok: m.overview_health_ok,
  watch: m.overview_health_watch,
  bad: m.overview_health_bad,
} as const

const ms = (value: number): string => {
  return m.overview_ms({ value: value.toFixed(1) })
}

const MINUTE_MS = 60_000

interface FrameTimeProps {
  serverId: string
  info: ServerInfo
}

const FrameTime = ({ serverId, info }: FrameTimeProps): JSX.Element => {
  const { data } = useQuery({
    ...metricsQueryOptions(serverId, 'frames', MINUTE_MS),
    refetchInterval: 10_000,
  })
  const worst = worstOf(data?.max ?? [])
  const budget = 1000 / info.targetFps
  const tone = frameHealth(info.frameMs, info.targetFps)

  return (
    <div className="mt-2 space-y-5">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-[26px] leading-none font-semibold tracking-[-0.015em] text-fg">
          {Math.round(info.fps)}
          <span className="ml-1.5 text-[15px] font-normal tracking-normal text-muted">
            {m.overview_fps_of({ target: info.targetFps })}
          </span>
        </p>
        <StateDot tone={tone} label={HEALTH_LABEL[tone]()} live />
      </div>
      <div className="space-y-2">
        <div className="flex items-baseline justify-between text-[14.5px]">
          <span className="text-muted">{m.overview_frame_time()}</span>
          <span>
            {ms(info.frameMs)}
            <span className="ml-1.5 text-[13px] text-dim">
              {m.overview_budget({ budget: ms(budget) })}
            </span>
          </span>
        </div>
        <Meter
          label={m.overview_frame_time()}
          value={info.frameMs}
          max={budget * 2}
          budget={budget}
          tone={tone}
        />
      </div>
      {worst !== undefined && (
        <div className="flex items-baseline justify-between text-[14.5px]">
          <span className="text-muted">{m.overview_frame_peak()}</span>
          <span>{ms(worst)}</span>
        </div>
      )}
    </div>
  )
}

interface HistoryProps {
  serverId: string
  range: Range
}

const PlayersHistory = ({ serverId, range }: HistoryProps): JSX.Element => {
  const { data, isPending } = useQuery(
    metricsQueryOptions(serverId, 'players', RANGES[range])
  )
  const points = data?.avg ?? []
  const latest = points.at(-1)?.[1]
  const format = (value: number): string => {
    return String(Math.round(value))
  }

  return (
    <div>
      <div className="flex items-baseline justify-between text-[14.5px]">
        <span className="text-muted">{m.overview_chart_players()}</span>
        {latest !== undefined && <span>{format(latest)}</span>}
      </div>
      {isPending ? (
        <EmptyState>{m.common_loading()}</EmptyState>
      ) : (
        <LineChart
          label={m.overview_chart_players()}
          points={points}
          format={format}
          className="mt-2"
        />
      )}
    </div>
  )
}

// saves come every couple of minutes, so finer points over 6 h fill the chart
const LONG_BUCKET_MS = 5 * MINUTE_MS
const FRAME_TICKS = [16.7, 50, 100, 1_000]

const WorstFrameHistory = ({
  serverId,
  range,
  targetFps,
}: HistoryProps & { targetFps: number }): JSX.Element => {
  const long = range === '6h'
  const { data, isPending } = useQuery(
    metricsQueryOptions(serverId, 'frames', RANGES[range])
  )
  const saves = useQuery({
    ...metricsQueryOptions(serverId, 'save', RANGES[range]),
    enabled: !long,
  })
  const points = long
    ? worstPer(data?.max ?? [], LONG_BUCKET_MS)
    : (data?.max ?? [])
  const worst = worstOf(points)
  const budget = 1000 / targetFps

  return (
    <div>
      <div className="flex items-baseline justify-between text-[14.5px]">
        <span className="text-muted">{m.overview_chart_worst_frame()}</span>
        {worst !== undefined && <span>{ms(worst)}</span>}
      </div>
      {isPending ? (
        <EmptyState>{m.common_loading()}</EmptyState>
      ) : (
        <LineChart
          label={m.overview_chart_worst_frame()}
          points={points}
          format={ms}
          reference={budget}
          log={{
            floor: budget * 0.8,
            ceiling: 120,
            // a tick right above the target would overlap its label
            ticks: FRAME_TICKS.filter((tick) => {
              return tick > budget * 1.5
            }),
          }}
          marks={
            long
              ? undefined
              : {
                  label: m.overview_chart_saves(),
                  times: (saves.data?.avg ?? []).map(([time]) => {
                    return time
                  }),
                  bucketMs: data?.bucketMs ?? 0,
                }
          }
          className="mt-3"
        />
      )}
    </div>
  )
}

interface Props {
  serverId: string
  info: ServerInfo | null
  connected: boolean
  range: Range
  onRangeChange: (range: Range) => void
}

export const Performance = ({
  serverId,
  info,
  connected,
  range,
  onRangeChange,
}: Props): JSX.Element => {
  let now: JSX.Element
  if (info) now = <FrameTime serverId={serverId} info={info} />
  else {
    now = (
      <EmptyState>
        {connected ? m.overview_waiting() : m.overview_offline()}
      </EmptyState>
    )
  }

  return (
    <div className="space-y-10">
      <section aria-labelledby="overview-performance">
        <SectionHeading
          id="overview-performance"
          title={m.overview_performance_title()}
        />
        {now}
      </section>
      <section aria-labelledby="overview-history" className="space-y-5">
        <SectionHeading
          id="overview-history"
          title={m.overview_history_title()}
        >
          <div className="flex gap-1.5">
            {(Object.keys(RANGES) as Range[]).map((key) => {
              return (
                <FilterChip
                  key={key}
                  active={key === range}
                  className="h-[28px] px-3 text-[13px]"
                  onClick={() => {
                    onRangeChange(key)
                  }}
                >
                  {key}
                </FilterChip>
              )
            })}
          </div>
        </SectionHeading>
        <PlayersHistory serverId={serverId} range={range} />
        <WorstFrameHistory
          serverId={serverId}
          range={range}
          targetFps={info?.targetFps ?? 120}
        />
      </section>
    </div>
  )
}
