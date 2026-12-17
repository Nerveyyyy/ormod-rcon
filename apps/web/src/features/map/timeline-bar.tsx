import {
  IconChevronLeft,
  IconChevronRight,
  IconPlayerPauseFilled,
  IconPlayerPlayFilled,
  IconTriangleInvertedFilled,
  IconX,
} from '@tabler/icons-react'
import type { JSX } from 'react'
import { memo, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { clock, toLocalInput } from '@/lib/time'
import { m } from '@/paraglide/messages.js'
import type { Death } from './movement'
import { Picker } from './picker'
import type { Span, Speed } from './timeline'
import { SPAN_MS, SPANS, SPEEDS } from './timeline'
import type { Timeline } from './use-timeline'

const SPAN_LABELS: Record<Span, () => string> = {
  '30m': m.map_timeline_span_30m,
  '1h': m.map_timeline_span_1h,
  '3h': m.map_timeline_span_3h,
  '6h': m.map_timeline_span_6h,
}
const STEP_MS = 10_000
// a typed date changes with every digit
const TYPING_MS = 700

// the same marks stand beside the kills and deaths of the open card
export const EncounterIcon = ({ kill }: { kill: boolean }): JSX.Element => {
  return kill ? (
    <IconTriangleInvertedFilled
      size={10}
      aria-hidden="true"
      className="shrink-0 text-(--map-selected-name)"
    />
  ) : (
    <IconX
      size={13}
      stroke={3.5}
      aria-hidden="true"
      className="shrink-0 text-(--map-death)"
    />
  )
}

interface MarksProps {
  deaths: Death[]
  selected: number | null
  from: number
  to: number
}

const Marks = memo(({ deaths, selected, from, to }: MarksProps) => {
  return deaths.map((death) => {
    const kill = death.player !== selected
    if (selected !== null && kill && death.killer !== selected) return null
    return (
      <span
        key={death.id}
        // the thumb stops half its width before either end
        style={{
          left: `calc(8px + (100% - 16px) * ${(death.at - from) / (to - from)})`,
        }}
        className="absolute top-0 grid h-3 -translate-x-1/2 place-items-center"
      >
        {selected === null ? (
          <span className="h-2 w-0.5 rounded-full bg-(--map-death)/70" />
        ) : (
          <EncounterIcon kill={kill} />
        )}
      </span>
    )
  })
})

interface StartProps {
  from: number
  onChange: (from: number) => void
}

const StartInput = ({ from, onChange }: StartProps): JSX.Element => {
  const [shown, setShown] = useState(from)
  const [typed, setTyped] = useState<string | null>(null)
  if (shown !== from) {
    setShown(from)
    setTyped(null)
  }
  const commit = (value: string): void => {
    setTyped(null)
    const time = Date.parse(value)
    // the years on the way to 2026 are dates too
    if (time > Date.parse('2020-01-01')) onChange(time)
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: each key starts the wait again
  useEffect(() => {
    if (!typed) return
    const timer = setTimeout(() => {
      commit(typed)
    }, TYPING_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [typed])
  return (
    <Input
      type="datetime-local"
      aria-label={m.map_timeline_from()}
      title={m.map_timeline_from()}
      value={typed ?? toLocalInput(from)}
      max={toLocalInput(Date.now())}
      onChange={(event) => {
        setTyped(event.target.value)
      }}
      className="h-[34px] w-auto min-w-0 text-sm max-nav:flex-1"
    />
  )
}

interface Props {
  timeline: Timeline
  deaths: Death[]
  // marks only the kills and deaths of this one
  selected: number | null
}

export const TimelineBar = ({
  timeline,
  deaths,
  selected,
}: Props): JSX.Element => {
  const slider = useRef<HTMLInputElement>(null)
  const time = useRef<HTMLSpanElement>(null)
  const { from, to, span, moment, playing, speed, timeAt } = timeline

  // moves with every frame, the rest of the page only follows now and then
  useEffect(() => {
    let frame = 0
    const tick = (now: number): void => {
      const at = timeAt(now)
      if (slider.current) slider.current.value = String(at)
      if (time.current) time.current.textContent = clock(at, true)
      if (playing) frame = requestAnimationFrame(tick)
    }
    tick(performance.now())
    return () => {
      cancelAnimationFrame(frame)
    }
  }, [timeAt, playing])

  return (
    <fieldset
      aria-label={m.map_timeline_label()}
      className="min-w-0 border-t border-line px-4 pt-2.5 pb-3 max-nav:px-2.5 max-nav:pt-1.5 max-nav:pb-2"
    >
      <div className="relative">
        <input
          ref={slider}
          type="range"
          min={from}
          max={to}
          step="any"
          aria-label={m.map_timeline_shown()}
          aria-valuetext={clock(moment, true)}
          onChange={(event) => {
            timeline.seek(event.target.valueAsNumber)
          }}
          onKeyDown={(event) => {
            const step = { ArrowRight: STEP_MS, ArrowLeft: -STEP_MS }[event.key]
            if (step === undefined) return
            event.preventDefault()
            timeline.seek(Math.max(from, Math.min(to, moment + step)))
          }}
          className="m-0 block h-9 w-full cursor-pointer"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
        >
          <Marks deaths={deaths} selected={selected} from={from} to={to} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          aria-label={playing ? m.map_timeline_pause() : m.map_timeline_play()}
          title={playing ? m.map_timeline_pause() : m.map_timeline_play()}
          onClick={timeline.toggle}
          className="w-[42px] px-0"
        >
          {playing ? (
            <IconPlayerPauseFilled aria-hidden="true" />
          ) : (
            <IconPlayerPlayFilled aria-hidden="true" />
          )}
        </Button>
        <Picker<Speed>
          label={m.map_timeline_speed()}
          value={speed}
          options={SPEEDS.map((value) => {
            return {
              value,
              label: m.map_timeline_speed_value({ speed: value }),
            }
          })}
          onChange={timeline.setSpeed}
          className="h-[34px] w-[82px] text-sm"
        />
        <span
          ref={time}
          className="ml-1.5 text-base font-semibold whitespace-nowrap"
        />
        <div className="ml-auto flex items-center gap-2 max-nav:w-full">
          <Button
            variant="plain"
            size="icon"
            aria-label={m.map_timeline_earlier()}
            title={m.map_timeline_earlier()}
            onClick={() => {
              timeline.open(from - SPAN_MS[span], span)
            }}
          >
            <IconChevronLeft aria-hidden="true" />
          </Button>
          <StartInput
            from={from}
            onChange={(start) => {
              timeline.open(start, span)
            }}
          />
          <Picker<Span>
            label={m.map_timeline_span()}
            value={span}
            options={SPANS.map((value) => {
              return { value, label: SPAN_LABELS[value]() }
            })}
            onChange={(length) => {
              timeline.open(
                timeline.newest ? Number.POSITIVE_INFINITY : from,
                length
              )
            }}
            className="h-[34px] min-w-[118px] text-sm"
          />
          <Button
            variant="plain"
            size="icon"
            aria-label={m.map_timeline_later()}
            title={m.map_timeline_later()}
            onClick={() => {
              timeline.open(to, span)
            }}
          >
            <IconChevronRight aria-hidden="true" />
          </Button>
        </div>
      </div>
    </fieldset>
  )
}
