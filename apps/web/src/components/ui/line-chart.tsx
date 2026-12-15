import type { JSX } from 'react'
import { useId, useState } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'

type Point = [number, number]

// percentage from the top, on a log scale when there is a floor
const heightOf = (value: number, ceiling: number, floor?: number): number => {
  if (floor === undefined) return 100 - (Math.max(0, value) / ceiling) * 100
  const share = Math.log(value / floor) / Math.log(ceiling / floor)
  return 100 - Math.max(0, share) * 100
}

// positions as percentages of the plot, y from the top
export const plot = (
  points: Point[],
  ceiling: number,
  floor?: number
): { x: number; y: number }[] => {
  const first = points[0]?.[0] ?? 0
  const span = (points.at(-1)?.[0] ?? 0) - first || 1
  return points.map(([time, value]) => {
    return {
      x: ((time - first) / span) * 100,
      y: heightOf(value, ceiling, floor),
    }
  })
}

const clock = (time: number): string => {
  return new Date(time).toLocaleTimeString(getLocale(), {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
}

interface LogScale {
  floor: number
  // the lowest the top of the scale can be, so a calm range stays calm
  ceiling: number
  ticks: number[]
}

interface Marks {
  label: string
  times: number[]
  // how long one point covers
  bucketMs: number
}

// an event can arrive a moment after the frame it belongs to
const MARK_DELAY_MS = 1_000
const SNAP_PERCENT = 1

interface Props {
  label: string
  points: Point[]
  format: (value: number) => string
  // a dashed line for the target or limit, also the floor of the scale
  reference?: number
  log?: LogScale
  // events drawn as ticks on the time axis
  marks?: Marks
  className?: string
}

export const LineChart = ({
  label,
  points,
  format,
  reference,
  log,
  marks,
  className,
}: Props): JSX.Element => {
  const gradient = useId()
  const [hover, setHover] = useState<number | null>(null)

  if (points.length < 2) {
    return <EmptyState>{m.ui_chart_empty()}</EmptyState>
  }

  const peak = Math.max(
    ...points.map(([, value]) => {
      return value
    })
  )
  const ceiling = Math.max(
    log?.ceiling ?? 0,
    Math.max(reference ?? 0, peak, 1) * 1.15
  )
  const coords = plot(points, ceiling, log?.floor)
  const ticks = (log?.ticks ?? [])
    .filter((value) => {
      return value < ceiling
    })
    .map((value) => {
      return { value, y: heightOf(value, ceiling, log?.floor) }
    })
  const start = points[0]?.[0] ?? 0
  const span = (points.at(-1)?.[0] ?? 0) - start || 1
  const markXs = (marks?.times ?? [])
    .map((time) => {
      return ((time - start) / span) * 100
    })
    .filter((x) => {
      return x >= 0 && x <= 100
    })
  const line = coords
    .map(({ x, y }, index) => {
      return `${index === 0 ? 'M' : 'L'}${x},${y}`
    })
    .join(' ')
  const last = coords.at(-1) ?? { x: 100, y: 100 }
  const hovered = hover === null ? undefined : coords[hover]
  const hoveredPoint = hover === null ? undefined : points[hover]
  const hoveredMark = marks?.times.some((time) => {
    const since = time - (hoveredPoint?.[0] ?? Number.POSITIVE_INFINITY)
    return since >= 0 && since < marks.bucketMs + MARK_DELAY_MS
  })

  return (
    <figure className={cn('relative', className)}>
      <figcaption className="sr-only">{label}</figcaption>
      <div
        className={cn('relative text-t1', log ? 'ml-11 h-[150px]' : 'h-[88px]')}
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          const at = ((event.clientX - box.left) / box.width) * 100
          let nearest = 0
          for (const [index, { x }] of coords.entries()) {
            if (Math.abs(x - at) < Math.abs((coords[nearest]?.x ?? 0) - at)) {
              nearest = index
            }
          }
          // spikes are thinner than a pixel, so the highest one close by wins
          if (log) {
            for (const [index, { x, y }] of coords.entries()) {
              const close = Math.abs(x - at) <= SNAP_PERCENT
              if (close && y < (coords[nearest]?.y ?? 0)) nearest = index
            }
          }
          setHover(nearest)
        }}
        onPointerLeave={() => {
          setHover(null)
        }}
      >
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map(({ value, y }) => {
            return (
              <line
                key={value}
                x1="0"
                x2="100"
                y1={y}
                y2={y}
                className="stroke-line"
                vectorEffect="non-scaling-stroke"
              />
            )
          })}
          {reference !== undefined && (
            <line
              x1="0"
              x2="100"
              y1={heightOf(reference, ceiling, log?.floor)}
              y2={heightOf(reference, ceiling, log?.floor)}
              className="stroke-dim/50"
              strokeDasharray="3 4"
              vectorEffect="non-scaling-stroke"
            />
          )}
          <path d={`${line} L100,100 L0,100 Z`} fill={`url(#${gradient})`} />
          <path
            d={line}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {[
          ...ticks.map(({ value }) => {
            return value
          }),
          ...(log && reference !== undefined ? [reference] : []),
        ].map((value) => {
          return (
            <span
              key={value}
              aria-hidden="true"
              className="absolute right-full mr-2 -translate-y-1/2 text-[13px] leading-none text-dim"
              style={{ top: `${heightOf(value, ceiling, log?.floor)}%` }}
            >
              {value.toLocaleString(getLocale(), { maximumFractionDigits: 1 })}
            </span>
          )
        })}
        {markXs.map((x) => {
          return (
            <span
              key={x}
              aria-hidden="true"
              className="absolute top-full h-[5px] w-px bg-t2"
              style={{ left: `${x}%` }}
            />
          )
        })}
        <span
          aria-hidden="true"
          className="absolute size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-t1 bg-ground"
          style={{ left: `${last.x}%`, top: `${last.y}%` }}
        />
        {hovered && hoveredPoint && (
          <>
            <span
              aria-hidden="true"
              className="absolute inset-y-0 w-px bg-line-2"
              style={{ left: `${hovered.x}%` }}
            />
            <span
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-md bg-pop px-2 py-1 text-[13px] whitespace-nowrap text-fg shadow-[var(--float-shadow)] [animation:fade-in_120ms_var(--ease)]"
              style={{
                left: `${Math.min(88, Math.max(12, hovered.x))}%`,
                top: `calc(${hovered.y}% - 8px)`,
              }}
            >
              <span className="text-dim">{clock(hoveredPoint[0])}</span>{' '}
              {format(hoveredPoint[1])}
              {hoveredMark && (
                <span className="text-muted"> · {marks?.label}</span>
              )}
            </span>
          </>
        )}
      </div>
      <div
        className={cn(
          'mt-1.5 flex justify-between text-[13px] text-dim',
          log && 'ml-11'
        )}
      >
        <span>{clock(start)}</span>
        {marks && markXs.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="h-[7px] w-px bg-t2" />
            {marks.label}
          </span>
        )}
        <span>{m.ui_chart_now()}</span>
      </div>
    </figure>
  )
}
