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
import type { Metric } from '../queries'
import { metricsQueryOptions } from '../queries'
import type { ServerInfo } from '../use-server-stream'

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

const FrameTime = ({ info }: { info: ServerInfo }): JSX.Element => {
  const budget = 1000 / info.targetFps
  const tone = frameHealth(info.frameMs, info.targetFps)
  const peakTone = frameHealth(info.frameMaxMs, info.targetFps)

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
      <div className="space-y-2">
        <div className="flex items-baseline justify-between text-[14.5px]">
          <span className="text-muted">{m.overview_frame_peak()}</span>
          <span>{ms(info.frameMaxMs)}</span>
        </div>
        <Meter
          label={m.overview_frame_peak()}
          value={info.frameMaxMs}
          max={budget * 2}
          budget={budget}
          tone={peakTone}
          mini
        />
      </div>
    </div>
  )
}

interface HistoryProps {
  serverId: string
  metric: Metric
  range: Range
  label: string
  reference?: number
  format: (value: number) => string
}

const History = ({
  serverId,
  metric,
  range,
  label,
  reference,
  format,
}: HistoryProps): JSX.Element => {
  const { data, isPending } = useQuery(
    metricsQueryOptions(serverId, metric, RANGES[range])
  )
  const points = data?.avg ?? []
  const latest = points.at(-1)?.[1]

  return (
    <div>
      <div className="flex items-baseline justify-between text-[14.5px]">
        <span className="text-muted">{label}</span>
        {latest !== undefined && <span>{format(latest)}</span>}
      </div>
      {isPending ? (
        <EmptyState>{m.common_loading()}</EmptyState>
      ) : (
        <LineChart
          label={label}
          points={points}
          format={format}
          reference={reference}
          className="mt-2"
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
  if (info) now = <FrameTime info={info} />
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
        <History
          serverId={serverId}
          metric="players"
          range={range}
          label={m.overview_chart_players()}
          format={(value) => {
            return String(Math.round(value))
          }}
        />
        <History
          serverId={serverId}
          metric="fps"
          range={range}
          label={m.overview_chart_fps()}
          reference={info?.targetFps}
          format={(value) => {
            return m.overview_fps({ value: Math.round(value) })
          }}
        />
      </section>
    </div>
  )
}
