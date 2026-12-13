import type { JSX } from 'react'
import { useId, useState } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'

type Point = [number, number]

// positions as percentages of the plot, y from the top
export const plot = (
  points: Point[],
  ceiling: number
): { x: number; y: number }[] => {
  const first = points[0]?.[0] ?? 0
  const span = (points.at(-1)?.[0] ?? 0) - first || 1
  return points.map(([time, value]) => {
    return {
      x: ((time - first) / span) * 100,
      y: 100 - (Math.max(0, value) / ceiling) * 100,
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

interface Props {
  label: string
  points: Point[]
  format: (value: number) => string
  // a dashed line for the target or limit, also the floor of the scale
  reference?: number
  className?: string
}

export const LineChart = ({
  label,
  points,
  format,
  reference,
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
  const ceiling = Math.max(reference ?? 0, peak, 1) * 1.15
  const coords = plot(points, ceiling)
  const line = coords
    .map(({ x, y }, index) => {
      return `${index === 0 ? 'M' : 'L'}${x},${y}`
    })
    .join(' ')
  const last = coords.at(-1) ?? { x: 100, y: 100 }
  const hovered = hover === null ? undefined : coords[hover]
  const hoveredPoint = hover === null ? undefined : points[hover]

  return (
    <figure className={cn('relative', className)}>
      <figcaption className="sr-only">{label}</figcaption>
      <div
        className="relative h-[88px] text-t1"
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          const at = ((event.clientX - box.left) / box.width) * 100
          let nearest = 0
          for (const [index, { x }] of coords.entries()) {
            if (Math.abs(x - at) < Math.abs((coords[nearest]?.x ?? 0) - at)) {
              nearest = index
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
          {reference !== undefined && (
            <line
              x1="0"
              x2="100"
              y1={100 - (reference / ceiling) * 100}
              y2={100 - (reference / ceiling) * 100}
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
            </span>
          </>
        )}
      </div>
      <div className="mt-1.5 flex justify-between text-[13px] text-dim">
        <span>{clock(points[0]?.[0] ?? 0)}</span>
        <span>{m.ui_chart_now()}</span>
      </div>
    </figure>
  )
}
