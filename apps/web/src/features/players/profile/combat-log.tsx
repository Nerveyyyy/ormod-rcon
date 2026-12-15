import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { FilterChip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { DROP, NUM, TABLE, TD, TH } from '@/components/ui/table'
import { dateTime } from '@/lib/time'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import type { Fight, Hit, HitFilter, HitResult } from '../combat-log'
import {
  damageOf,
  filterHits,
  fullName,
  groupFights,
  hitResult,
  isRobot,
  isSelf,
  mergeCombatLogs,
} from '../combat-log'
import { ItemArt } from '../item-art'
import { itemName, itemQuality, readableId } from '../items'
import type { SnapshotScope } from './snapshots'
import { SnapshotBar, useSnapshots } from './snapshots'

// fights on the page before the caller asks for more
const FIGHTS = 25
// a phone shows four columns and a desktop eight, so a fight's title spans the
// shared four and runs on over the rest
const PHONE_COLUMNS = 4

const FILTERS = {
  all: m.players_combat_filter_all,
  players: m.players_combat_filter_players,
  dealt: m.players_combat_filter_dealt,
  taken: m.players_combat_filter_taken,
} satisfies Record<HitFilter, () => string>

const RESULT = {
  hit: null,
  kill: m.players_combat_kill,
  broken: m.players_combat_broken,
  already_down: m.players_combat_already_down,
  unconfirmed: m.players_combat_unconfirmed,
} satisfies Record<HitResult, (() => string) | null>

const timeOf = (at: number): string => {
  return new Intl.DateTimeFormat(getLocale(), {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(at)
}

const num = (value: number): string => {
  return value.toLocaleString(undefined, { maximumFractionDigits: 0 })
}

interface FighterProps {
  name: string
  self: boolean
  // a building or a turret has no player behind it
  thing?: boolean
}

const Fighter = ({ name, self, thing }: FighterProps): JSX.Element => {
  if (self) return <span className="font-medium">{fullName(name)}</span>
  if (thing || isRobot(name) || name === '') {
    return (
      <span className="text-muted" title={name}>
        {readableId(name)}
      </span>
    )
  }
  const search = fullName(name)
  // the game gives a name and no steam id, so this is a search
  return (
    <Link
      to="/players"
      search={{ q: search }}
      title={m.players_combat_find({ name: search })}
      className="font-medium text-accent-bright hover:underline"
    >
      {search}
    </Link>
  )
}

const HpBar = ({ hit }: { hit: Hit }): JSX.Element => {
  const before = Math.max(0, hit.before)
  const after = Math.max(0, hit.after)
  // a robot part can hold more than a player's 100
  const max = Math.max(100, before)
  return (
    <span className="flex items-center gap-2">
      <span className="w-7 text-right text-muted">{num(before)}</span>
      <span
        aria-hidden="true"
        className="flex h-1 flex-1 overflow-hidden rounded-[2px] bg-line"
      >
        <span className="bg-t1" style={{ width: `${(after / max) * 100}%` }} />
        <span
          className="bg-bad"
          style={{ width: `${((before - after) / max) * 100}%` }}
        />
      </span>
      <span className="w-7">{num(after)}</span>
    </span>
  )
}

interface HitRowProps {
  hit: Hit
  names: string[]
}

const HitRow = ({ hit, names }: HitRowProps): JSX.Element => {
  const result = hitResult(hit)
  const label = RESULT[result]?.()
  const quality = itemQuality(hit.weapon)
  const faded = result === 'unconfirmed' || result === 'already_down'
  const damage = damageOf(hit)
  const structure = hit.part === 'main'
  const part = hit.part === 'plate' || structure ? null : hit.part
  return (
    <tr
      className={cn(
        'h-[41px] border-b border-line transition-colors duration-150 hover:bg-fg/3',
        result === 'kill' && 'bg-bad/8 hover:bg-bad/12',
        faded && 'text-muted'
      )}
    >
      <td className={cn(TD, 'text-[13px] text-dim nav:text-[13.5px]')}>
        {timeOf(hit.at)}
      </td>
      <td className={TD}>
        <Fighter name={hit.attacker} self={isSelf(hit.attacker, names)} />
        <span className="block truncate text-[13px] leading-tight text-dim nav:hidden">
          {itemName(hit.weapon)}
        </span>
      </td>
      <td className={cn(TD, DROP)} title={hit.weapon}>
        <span className="flex min-w-0 items-center gap-2.5">
          <ItemArt id={hit.weapon} size={30} className="rounded-sm" />
          <span className="truncate">{itemName(hit.weapon)}</span>
          {quality && (
            <span className="shrink-0 text-[13px] text-dim">{quality}</span>
          )}
        </span>
      </td>
      <td className={TD}>
        <Fighter
          name={hit.target}
          self={isSelf(hit.target, names)}
          thing={structure}
        />
        {part && (
          <span className="block truncate text-[13px] leading-tight text-dim nav:hidden">
            {part}
          </span>
        )}
      </td>
      <td className={cn(TD, DROP, 'text-muted')}>
        {structure ? m.players_combat_structure() : part}
      </td>
      <td
        className={cn(TD, DROP, NUM, 'text-muted')}
        title={m.players_combat_penetration({ value: hit.penetration })}
      >
        {m.players_combat_meters({
          distance: hit.distance.toLocaleString(undefined, {
            maximumFractionDigits: 1,
          }),
        })}
      </td>
      <td className={cn(TD, NUM, 'max-nav:whitespace-normal')}>
        {!faded && <span className="font-medium">{num(damage)}</span>}
        {label && (
          <span
            title={
              result === 'unconfirmed'
                ? m.players_combat_unconfirmed_hint()
                : undefined
            }
            className={cn(
              'text-[13px]',
              result === 'kill' ? 'font-semibold text-bad' : 'text-dim',
              !faded && 'ml-2 max-nav:ml-0 max-nav:block max-nav:leading-tight'
            )}
          >
            {label}
          </span>
        )}
      </td>
      <td className={cn(TD, DROP)}>
        {result !== 'unconfirmed' && <HpBar hit={hit} />}
      </td>
    </tr>
  )
}

interface FightRowsProps {
  fight: Fight
  names: string[]
}

const FightRows = ({ fight, names }: FightRowsProps): JSX.Element => {
  return (
    <tbody>
      <tr>
        <th
          scope="rowgroup"
          colSpan={PHONE_COLUMNS}
          className="border-b border-line-2 pt-6 pb-2 text-left font-normal"
        >
          <span className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 text-[13.5px] text-muted nav:w-[160%]">
            {fight.opponents.length > 0 && (
              <span className="text-[14.5px] font-semibold text-fg">
                {fight.opponents
                  .map(({ name, person }) => {
                    return person ? fullName(name) : readableId(name)
                  })
                  .join(', ')}
              </span>
            )}
            <time
              dateTime={new Date(fight.from).toISOString()}
              className="text-dim"
            >
              {dateTime(new Date(fight.from).toISOString())}
            </time>
            <span>{m.players_combat_hits({ count: fight.hits.length })}</span>
            {fight.dealt > 0 && (
              <span>
                {m.players_combat_fight_dealt({ damage: num(fight.dealt) })}
              </span>
            )}
            {fight.taken > 0 && (
              <span>
                {m.players_combat_fight_taken({ damage: num(fight.taken) })}
              </span>
            )}
            {fight.kills > 0 && (
              <span className="font-medium text-fg">
                {m.players_combat_fight_kills({ count: fight.kills })}
              </span>
            )}
            {fight.died && (
              <span className="font-medium text-bad">
                {m.players_combat_fight_died()}
              </span>
            )}
          </span>
        </th>
        <td
          colSpan={PHONE_COLUMNS}
          className={cn(DROP, 'border-b border-line-2')}
        />
      </tr>
      {fight.hits.map((hit, index) => {
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: one shot can log the same line twice
          <HitRow key={`${hit.at}-${index}`} hit={hit} names={names} />
        )
      })}
    </tbody>
  )
}

interface Props {
  scope: SnapshotScope
  // every name the player has used, the log has no steam ids
  names: string[]
}

export const CombatLogTab = ({ scope, names }: Props): JSX.Element => {
  const history = useSnapshots(scope, 'combat-log')
  const { entries } = history
  const [filter, setFilter] = useState<HitFilter>('all')
  const [limit, setLimit] = useState(FIGHTS)
  const { hits, unknown } = useMemo(() => {
    return mergeCombatLogs(entries)
  }, [entries])
  const fights = useMemo(() => {
    return groupFights(filterHits(hits, filter, names), names)
  }, [hits, filter, names])
  const [latest] = entries

  return (
    <section aria-label={m.players_tab_combat()} className="space-y-3">
      <SnapshotBar scope={scope} history={history} takenAt={latest?.takenAt} />
      {latest && hits.length === 0 && unknown.length === 0 && (
        <EmptyState>{m.players_combat_empty()}</EmptyState>
      )}
      {hits.length > 0 && (
        <>
          <fieldset className="flex flex-wrap gap-1.5">
            <legend className="sr-only">
              {m.players_combat_filter_label()}
            </legend>
            {(Object.keys(FILTERS) as HitFilter[]).map((key) => {
              return (
                <FilterChip
                  key={key}
                  active={filter === key}
                  count={filterHits(hits, key, names).length}
                  onClick={() => {
                    setFilter(key)
                    setLimit(FIGHTS)
                  }}
                >
                  {FILTERS[key]()}
                </FilterChip>
              )
            })}
          </fieldset>
          {fights.length === 0 ? (
            <EmptyState>{m.players_combat_no_match()}</EmptyState>
          ) : (
            <table className={cn(TABLE, 'table-fixed')}>
              <thead>
                <tr>
                  <th scope="col" className={cn(TH, 'w-[66px] nav:w-[86px]')}>
                    {m.players_combat_time()}
                  </th>
                  <th scope="col" className={TH}>
                    {m.players_combat_attacker()}
                  </th>
                  <th scope="col" className={cn(TH, DROP, 'w-[17%]')}>
                    {m.players_combat_weapon()}
                  </th>
                  <th scope="col" className={TH}>
                    {m.players_combat_target()}
                  </th>
                  <th scope="col" className={cn(TH, DROP, 'w-[11%]')}>
                    {m.players_combat_part()}
                  </th>
                  <th scope="col" className={cn(TH, DROP, NUM, 'w-[80px]')}>
                    {m.players_combat_distance()}
                  </th>
                  <th
                    scope="col"
                    className={cn(TH, NUM, 'w-[94px] nav:w-[120px]')}
                  >
                    {m.players_combat_damage()}
                  </th>
                  <th scope="col" className={cn(TH, DROP, 'w-[17%]')}>
                    {m.players_combat_hp()}
                  </th>
                </tr>
              </thead>
              {fights.slice(0, limit).map((fight) => {
                return <FightRows key={fight.to} fight={fight} names={names} />
              })}
            </table>
          )}
          {(fights.length > limit || history.hasOlder) && (
            <Button
              size="sm"
              disabled={history.loadingOlder}
              onClick={() => {
                if (fights.length <= limit) history.loadOlder()
                setLimit(limit + FIGHTS)
              }}
            >
              {m.players_combat_more()}
            </Button>
          )}
        </>
      )}
      {unknown.length > 0 && (
        <details className="text-[14px] text-muted">
          <summary className="cursor-pointer">
            {m.players_combat_unknown()}
          </summary>
          <ol className="mt-2 space-y-1 font-mono text-[13px]">
            {unknown.map((line, index) => {
              // biome-ignore lint/suspicious/noArrayIndexKey: log lines repeat and keep their order
              return <li key={index}>{line}</li>
            })}
          </ol>
        </details>
      )}
    </section>
  )
}
