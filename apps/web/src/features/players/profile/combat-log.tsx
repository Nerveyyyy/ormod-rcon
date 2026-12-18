import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { FilterChip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { FormError } from '@/components/ui/form-error'
import { DROP, NUM, TABLE, TD, TH } from '@/components/ui/table'
import { errorMessage } from '@/lib/errors'
import { dateTime } from '@/lib/time'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import type { Fight, Hit, HitFilter, HitResult } from '../combat-log'
import {
  damageOf,
  filterHits,
  groupFights,
  hitResult,
  hitTime,
} from '../combat-log'
import { ItemArt } from '../item-art'
import { itemName, itemQuality, readableId } from '../items'
import { hitsQueryOptions } from '../queries'
import type { SnapshotScope } from './snapshots'
import { InlineSelect } from './snapshots'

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
  name: string | null
  steamId: string | null
  self: boolean
}

const Fighter = ({ name, steamId, self }: FighterProps): JSX.Element => {
  const text = name ?? ''
  if (self) return <span className="font-medium">{text}</span>
  if (steamId === null) {
    return (
      <span className="text-muted" title={text}>
        {readableId(text)}
      </span>
    )
  }
  return (
    <Link
      to="/players/$steamId"
      params={{ steamId }}
      className="font-medium text-accent-bright hover:underline"
    >
      {text || steamId}
    </Link>
  )
}

const HpBar = ({ hit }: { hit: Hit }): JSX.Element => {
  const before = Math.max(0, hit.oldHp)
  const after = Math.max(0, hit.newHp)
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
  steamId: string
}

const HitRow = ({ hit, steamId }: HitRowProps): JSX.Element => {
  const result = hitResult(hit)
  const label = RESULT[result]?.()
  const weapon = hit.weapon ?? hit.bulletType
  const ammo =
    hit.weapon !== null &&
    hit.bulletType !== null &&
    hit.bulletType !== hit.weapon
      ? hit.bulletType
      : null
  const quality = weapon ? itemQuality(weapon) : null
  const faded = result === 'unconfirmed' || result === 'already_down'
  const damage = damageOf(hit)
  const location = hit.hitLocation ?? ''
  const structure = location === 'main'
  const part = location === 'plate' || structure ? null : location
  return (
    <tr
      className={cn(
        'h-[41px] border-b border-line transition-colors duration-150 hover:bg-fg/3',
        result === 'kill' && 'bg-bad/8 hover:bg-bad/12',
        faded && 'text-muted'
      )}
    >
      <td className={cn(TD, 'text-[13px] text-dim nav:text-[13.5px]')}>
        {timeOf(hitTime(hit))}
      </td>
      <td className={TD}>
        <Fighter
          name={hit.shooter}
          steamId={hit.shooterSteamId}
          self={hit.shooterSteamId === steamId}
        />
        {weapon && (
          <span className="block truncate text-[13px] leading-tight text-dim nav:hidden">
            {itemName(weapon)}
          </span>
        )}
      </td>
      <td className={cn(TD, DROP)} title={weapon ?? undefined}>
        {weapon && (
          <span className="flex min-w-0 items-center gap-2.5">
            <ItemArt id={weapon} size={30} className="rounded-sm" />
            <span className="truncate">{itemName(weapon)}</span>
            {quality && (
              <span className="shrink-0 text-[13px] text-dim">{quality}</span>
            )}
            {ammo && (
              <span className="shrink-0 text-[13px] text-dim">
                {itemName(ammo)}
              </span>
            )}
          </span>
        )}
      </td>
      <td className={TD}>
        <Fighter
          name={hit.target}
          steamId={hit.targetSteamId}
          self={hit.targetSteamId === steamId}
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
  steamId: string
}

const FightRows = ({ fight, steamId }: FightRowsProps): JSX.Element => {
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
                    return person ? name : readableId(name)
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
      {fight.hits.map((hit) => {
        return <HitRow key={hit.id} hit={hit} steamId={steamId} />
      })}
    </tbody>
  )
}

interface Props {
  scope: SnapshotScope
}

export const CombatLogTab = ({ scope }: Props): JSX.Element => {
  const { serverId, steamId } = scope
  const query = useInfiniteQuery(hitsQueryOptions(serverId, steamId))
  const [filter, setFilter] = useState<HitFilter>('all')
  const [limit, setLimit] = useState(FIGHTS)
  const hits = useMemo(() => {
    return (query.data?.pages ?? []).flatMap((page) => {
      return page.items
    })
  }, [query.data])
  const fights = useMemo(() => {
    return groupFights(filterHits(hits, filter, steamId), steamId)
  }, [hits, filter, steamId])

  return (
    <section aria-label={m.players_tab_combat()} className="space-y-3">
      {scope.servers.length > 1 && (
        <div className="flex justify-end">
          <InlineSelect
            label={m.players_snapshot_server()}
            hideLabel
            value={serverId}
            options={scope.servers.map((server) => {
              return { value: server.id, label: server.name }
            })}
            onChange={scope.onServerChange}
          />
        </div>
      )}
      {query.error && <FormError>{errorMessage(query.error)}</FormError>}
      {query.data && hits.length === 0 && (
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
                  count={filterHits(hits, key, steamId).length}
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
                return (
                  <FightRows key={fight.to} fight={fight} steamId={steamId} />
                )
              })}
            </table>
          )}
          {(fights.length > limit || query.hasNextPage) && (
            <Button
              size="sm"
              disabled={query.isFetchingNextPage}
              onClick={() => {
                if (fights.length <= limit) void query.fetchNextPage()
                setLimit(limit + FIGHTS)
              }}
            >
              {m.players_combat_more()}
            </Button>
          )}
        </>
      )}
    </section>
  )
}
