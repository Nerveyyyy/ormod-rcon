import type { JSX } from 'react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Toggle } from '@/components/ui/toggle'
import { localDay } from '@/lib/time'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import type { HeatKind, HeatRange } from './heat'
import { HEAT_KINDS, HEAT_RANGES, heatTokens } from './heat'
import { FLOAT } from './map-view'
import { Picker } from './picker'
import type { HeatFilters } from './queries'

const KINDS: Record<HeatKind, () => string> = {
  deaths: m.map_heat_kind_deaths,
  visitors: m.map_heat_kind_visitors,
  time: m.map_heat_kind_time,
}
const RANGES: Record<HeatRange, () => string> = {
  '1h': m.map_heat_range_1h,
  '6h': m.map_heat_range_6h,
  '24h': m.map_heat_range_24h,
  '7d': m.map_heat_range_7d,
  '30d': m.map_heat_range_30d,
}
const FIRST_DAY = '2020-01-01'
// the api takes 31 days at most
const MOST_DAYS = 30
const DATE_INPUT = 'h-[34px] w-auto min-w-[142px] px-2 text-sm max-nav:flex-1'

interface DatesProps {
  start: string
  end: string
  onApply: (start: string, end: string) => void
}

// applied by the button, a typed date changes with every digit
const DateRange = ({ start, end, onApply }: DatesProps): JSX.Element => {
  const [from, setFrom] = useState(start)
  const [to, setTo] = useState(end)
  const today = localDay(Date.now())
  let last = today
  // a half typed year can be past any date
  if (from >= FIRST_DAY && from <= today) {
    const furthest = localDay(`${from}T00:00`, MOST_DAYS - 1)
    if (furthest < today) last = furthest
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        onApply(from, to)
      }}
      className="flex flex-wrap items-center gap-2"
    >
      <Input
        type="date"
        aria-label={m.map_heat_date_start()}
        title={m.map_heat_date_start()}
        required
        min={FIRST_DAY}
        max={today}
        value={from}
        onChange={(event) => {
          setFrom(event.target.value)
        }}
        className={DATE_INPUT}
      />
      <Input
        type="date"
        aria-label={m.map_heat_date_end()}
        title={m.map_heat_date_end()}
        required
        min={from}
        max={last}
        value={to}
        onChange={(event) => {
          setTo(event.target.value)
        }}
        className={DATE_INPUT}
      />
      <Button type="submit" size="sm">
        {m.map_heat_apply()}
      </Button>
    </form>
  )
}
const LEGENDS: Record<HeatKind, () => string> = {
  deaths: m.map_heat_legend_deaths,
  visitors: m.map_heat_legend_visitors,
  time: m.map_heat_legend_time,
}

interface BarProps {
  filters: HeatFilters
  onChange: (next: Partial<HeatFilters>) => void
}

export const HeatBar = ({ filters, onChange }: BarProps): JSX.Element => {
  const name = useId()
  const hint = useId()
  const label = useId()
  const { start, end } = filters
  const custom = start && end ? { start, end } : undefined
  // one person is not a count of visitors
  const kinds = HEAT_KINDS.filter((kind) => {
    return kind !== 'visitors' || !filters.steamId
  })
  return (
    // over the loading cover, so a slow or failed answer can be swapped
    <div
      className={cn(
        FLOAT,
        'static z-10 flex flex-wrap items-center gap-2 rounded-[10px] p-1.5'
      )}
    >
      <fieldset aria-label={m.map_heat_kind()} className="flex gap-0.5">
        {kinds.map((kind) => {
          return (
            <label
              key={kind}
              className="flex h-[34px] cursor-pointer items-center rounded-[7px] px-[13px] text-sm font-medium whitespace-nowrap text-muted transition-colors duration-150 hover:text-fg has-checked:bg-line-2 has-checked:text-fg has-focus-visible:outline-2 has-focus-visible:outline-accent max-nav:px-[9px] max-nav:text-[13px]"
            >
              <input
                type="radio"
                name={name}
                checked={filters.kind === kind}
                onChange={() => {
                  onChange({ kind })
                }}
                className="sr-only"
              />
              {KINDS[kind]()}
            </label>
          )
        })}
      </fieldset>
      <Picker<HeatRange | 'custom'>
        label={m.map_heat_range()}
        value={custom ? 'custom' : filters.range}
        options={[
          ...HEAT_RANGES.map((range) => {
            return { value: range, label: RANGES[range]() }
          }),
          { value: 'custom' as const, label: m.map_heat_range_custom() },
        ]}
        onChange={(range) => {
          if (range !== 'custom') {
            onChange({ range, start: undefined, end: undefined })
            return
          }
          const today = localDay(Date.now())
          onChange({ start: localDay(Date.now(), -6), end: today })
        }}
        className="h-[34px] min-w-[132px] text-sm"
      />
      {custom && (
        <DateRange
          key={`${custom.start} ${custom.end}`}
          {...custom}
          onApply={(from, to) => {
            onChange({ start: from, end: to })
          }}
        />
      )}
      {filters.kind === 'time' && (
        <div
          title={m.map_heat_stays_hint()}
          className="flex h-[34px] items-center gap-2 px-2 text-sm font-medium whitespace-nowrap text-muted"
        >
          <Toggle
            checked={filters.hideStays}
            aria-labelledby={label}
            aria-describedby={hint}
            onChange={(hideStays) => {
              onChange({ hideStays })
            }}
          />
          <span id={label}>{m.map_heat_stays()}</span>
          <span id={hint} className="sr-only">
            {m.map_heat_stays_hint()}
          </span>
        </div>
      )}
    </div>
  )
}

export const HeatLegend = ({ kind }: { kind: HeatKind }): JSX.Element => {
  const colors = heatTokens(kind).map((name) => {
    return `var(${name})`
  })
  return (
    <div
      className={cn(
        FLOAT,
        'pointer-events-none bottom-4 left-4 w-[232px] rounded-[10px] px-3.5 pt-2.5 pb-[9px] text-[13px] text-muted max-nav:bottom-2.5 max-nav:left-2.5 max-nav:w-[170px]'
      )}
    >
      {LEGENDS[kind]()}
      <div
        className="mt-2 mb-[5px] h-2 rounded-[3px]"
        style={{ background: `linear-gradient(90deg, ${colors.join(', ')})` }}
      />
      <div className="flex justify-between">
        <span>{m.map_heat_few()}</span>
        <span>{m.map_heat_most()}</span>
      </div>
    </div>
  )
}
