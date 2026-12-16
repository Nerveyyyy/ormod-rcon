import type { JSX } from 'react'
import { useId } from 'react'
import { Toggle } from '@/components/ui/toggle'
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
      <Picker
        label={m.map_heat_range()}
        value={filters.range}
        options={HEAT_RANGES.map((range) => {
          return { value: range, label: RANGES[range]() }
        })}
        onChange={(range) => {
          onChange({ range })
        }}
        className="h-[34px] min-w-[132px] text-sm"
      />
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
