import type { JSX, ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeading } from '@/components/ui/section-heading'
import { errorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import type { Heat, HeatKind } from './heat'
import { heatText, heatTokens, heatValue, spent, stayText } from './heat'
import { HeatCauses } from './heat-causes'
import { HeatPlayer } from './heat-player'
import type { HeatFilters } from './queries'
import type { World } from './world'
import { areaAt, nearest } from './world'

const TITLES: Record<HeatKind, () => string> = {
  deaths: m.map_heat_title_deaths,
  visitors: m.map_heat_title_visitors,
  time: m.map_heat_title_time,
}
const NONE: Record<HeatKind, () => string> = {
  deaths: m.map_heat_none_deaths,
  visitors: m.map_heat_none_visitors,
  time: m.map_heat_none_time,
}

interface RankingProps {
  heat: Heat
  world: World
  onPlace: (x: number, z: number) => void
}

const Ranking = ({ heat, world, onPlace }: RankingProps): JSX.Element => {
  const { kind, places } = heat
  const most = places[0]?.value ?? 1
  const [, color] = heatTokens(kind)
  return (
    <ul className="px-2.5 pb-3 max-nav:px-1.5 nav:min-h-40 nav:flex-1 nav:overflow-y-auto">
      {places.map(({ x, z, value, stay }) => {
        return (
          <li key={`${x} ${z}`}>
            <button
              type="button"
              onClick={() => {
                onPlace(x, z)
              }}
              className="block w-full rounded-[7px] px-2.5 py-[7px] text-left transition-colors duration-150 hover:bg-fg/4 focus-visible:-outline-offset-2"
            >
              <span className="flex justify-between gap-3">
                <span className="truncate font-medium">
                  {nearest(world.plots, x, z).item?.name}
                </span>
                <span className="shrink-0 text-muted">
                  {heatValue(kind, value)}
                </span>
              </span>
              <span className="mt-[5px] mb-[3px] block h-1 overflow-hidden rounded-[2px] bg-line">
                <span
                  className="block h-full rounded-[2px]"
                  style={{
                    width: `${(value / most) * 100}%`,
                    background: `var(${color})`,
                  }}
                />
              </span>
              <span className="block truncate text-[13px] text-dim">
                {[areaAt(world, x, z), stay !== null && stayText(stay)]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

interface Props {
  // the chosen ones, an older answer can still be of another kind
  filters: HeatFilters
  onFilters: (next: Partial<HeatFilters>) => void
  heat: Heat | undefined
  // a newer answer is on its way
  stale: boolean
  error: Error | null
  onRetry: () => void
  // nothing until its file is there
  world: World | undefined
  // how many servers were asked for
  servers: number
  status: ReactNode
  onPlace: (x: number, z: number) => void
}

export const HeatPanel = ({
  filters,
  onFilters,
  heat,
  stale,
  error,
  onRetry,
  world,
  servers,
  status,
  onPlace,
}: Props): JSX.Element => {
  const shown = heat?.kind ?? filters.kind
  let total: string | undefined
  if (stale) total = m.common_loading()
  else if (heat && heat.total > 0) {
    total =
      shown === 'visitors'
        ? heatText(shown, heat.total)
        : heatValue(shown, heat.total)
  }

  let body: ReactNode
  if (heat?.total === 0) body = NONE[shown]()
  else if (heat && world?.grid) body = m.map_heat_places_no_file()
  else if (heat && world && heat.places.length === 0) {
    body = m.map_heat_places_none()
  } else if (!heat || !world) body = m.common_loading()

  const failed = error !== null && !heat

  const notes = [
    status,
    heat && heat.every > 1 && m.map_heat_every({ every: heat.every }),
    heat?.hidden &&
      heat.hidden.players > 0 &&
      m.map_heat_hidden({
        time: spent(heat.hidden.seconds),
        players: m.map_heat_players({ count: heat.hidden.players }),
      }),
    // an older answer can be of fewer servers
    heat &&
      !stale &&
      heat.servers < servers &&
      m.map_heat_servers({ counted: heat.servers, total: servers }),
  ].filter(Boolean)

  return (
    <aside
      aria-labelledby="map-heat"
      aria-busy={stale}
      className="flex min-h-0 flex-col overflow-y-auto border-line max-nav:border-t nav:border-l"
    >
      <SectionHeading
        id="map-heat"
        title={TITLES[shown]()}
        count={total}
        className="px-5 pt-3 pb-1.5 max-nav:px-4 max-nav:pt-1.5 max-nav:pb-0.5"
      />
      {notes.map((note, i) => {
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: the lines are fixed
          <p key={i} className="px-5 pb-2 text-sm text-muted max-nav:px-4">
            {note}
          </p>
        )
      })}
      <HeatPlayer
        steamId={filters.steamId}
        onPick={(steamId) => {
          onFilters({ steamId })
        }}
      >
        <div
          className={cn(
            'flex min-h-0 flex-1 flex-col transition-opacity duration-150',
            stale && 'opacity-45'
          )}
        >
          {shown === 'deaths' && heat && (
            <HeatCauses
              reasons={heat.reasons}
              by={filters.by}
              onPick={(by) => {
                onFilters({ by })
              }}
            />
          )}
          {failed && (
            <div className="flex items-center gap-3 px-5 py-3 text-sm text-muted max-nav:px-4">
              <span role="alert">{errorMessage(error)}</span>
              <Button variant="ghost" size="sm" onClick={onRetry}>
                {m.common_retry()}
              </Button>
            </div>
          )}
          {!failed && body && (
            <EmptyState className="px-5 max-nav:px-4">{body}</EmptyState>
          )}
          {!body && heat && world && (
            <Ranking heat={heat} world={world} onPlace={onPlace} />
          )}
        </div>
      </HeatPlayer>
    </aside>
  )
}
