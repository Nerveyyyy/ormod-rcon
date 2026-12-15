import { useQueries } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeading } from '@/components/ui/section-heading'
import { StateDot } from '@/components/ui/state-dot'
import { DROP, TABLE, TD, TH, TR } from '@/components/ui/table'
import { When } from '@/components/ui/when'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { FlagChips } from '../flags'
import type { PartyMate } from '../party-history'
import { partyHistory } from '../party-history'
import type { PlayerProfile } from '../queries'
import { playerQueryOptions } from '../queries'
import type { SnapshotScope } from './snapshots'
import { SnapshotBar, useSnapshots } from './snapshots'

interface MateProps {
  mate: PartyMate
  leader: boolean
  // undefined while it loads, or when the panel has never seen them
  profile?: PlayerProfile
  // a previous member has an end date where a current one has a state
  previous?: boolean
}

const MateRow = ({
  mate,
  leader,
  profile,
  previous = false,
}: MateProps): JSX.Element => {
  return (
    <tr className={TR}>
      <td className={TD}>
        <span className="flex min-w-0 items-center gap-2">
          <Link
            to="/players/$steamId"
            params={{ steamId: mate.steamId }}
            className="truncate font-medium hover:underline"
          >
            {mate.displayName}
          </Link>
          {leader && (
            <Chip className="h-[22px] px-2 text-[12.5px]">
              {m.players_party_leader()}
            </Chip>
          )}
        </span>
      </td>
      <td className={cn(TD, DROP)}>
        {profile &&
          (profile.flags.length > 0 ? (
            <FlagChips flags={profile.flags} />
          ) : (
            <span className="text-dim">{m.players_party_no_flags()}</span>
          ))}
      </td>
      <td className={cn(TD, 'text-[13.5px]', previous && DROP)}>
        <span className="max-nav:hidden">
          <When iso={mate.since} />
        </span>
        <span className="nav:hidden">
          <When iso={mate.since} short />
        </span>
      </td>
      <td className={cn(TD, 'text-[13.5px]')}>
        {previous
          ? mate.until && <When iso={mate.until} />
          : profile && (
              <StateDot
                tone={profile.online ? 'ok' : 'offline'}
                label={
                  profile.online
                    ? m.players_online()
                    : m.players_party_offline()
                }
              />
            )}
      </td>
    </tr>
  )
}

interface MatesProps {
  mates: PartyMate[]
  leaders: string[]
  profiles: Map<string, PlayerProfile>
  previous?: boolean
}

const Mates = ({
  mates,
  leaders,
  profiles,
  previous = false,
}: MatesProps): JSX.Element => {
  return (
    <table className={cn(TABLE, 'table-fixed')}>
      <thead>
        <tr>
          <th scope="col" className={cn(TH, 'w-[40%] nav:w-[26%]')}>
            {m.common_name()}
          </th>
          <th scope="col" className={cn(TH, DROP)}>
            {m.players_party_flags()}
          </th>
          <th scope="col" className={cn(TH, 'nav:w-[220px]', previous && DROP)}>
            {previous ? m.players_party_from() : m.players_party_since()}
          </th>
          <th scope="col" className={cn(TH, 'nav:w-[220px]')}>
            {previous ? m.players_party_until() : m.players_party_status()}
          </th>
        </tr>
      </thead>
      <tbody>
        {mates.map((mate) => {
          return (
            <MateRow
              key={mate.steamId}
              mate={mate}
              leader={leaders.includes(mate.steamId)}
              profile={profiles.get(mate.steamId)}
              previous={previous}
            />
          )
        })}
      </tbody>
    </table>
  )
}

interface Props {
  scope: SnapshotScope
}

export const PartyTab = ({ scope }: Props): JSX.Element => {
  const history = useSnapshots(scope, 'party')
  const { entries } = history
  const [latest] = entries
  const { current, previous } = useMemo(() => {
    const mates = partyHistory(entries)
    return {
      // everyone here now is in the list, the player too
      current: mates.filter((mate) => {
        return mate.until === null
      }),
      previous: mates.filter((mate) => {
        return mate.until !== null && mate.steamId !== scope.steamId
      }),
    }
  }, [entries, scope.steamId])
  const profiles = useQueries({
    queries: [...current, ...previous].map((mate) => {
      return playerQueryOptions(mate.steamId)
    }),
    combine: (results) => {
      return new Map(
        results.flatMap((result) => {
          return result.data ? [[result.data.steamId, result.data]] : []
        })
      )
    },
  })
  const leaders =
    latest?.data.parties.map((party) => {
      return party.leaderSteamId
    }) ?? []

  return (
    <section aria-label={m.players_tab_party()} className="space-y-3">
      <SnapshotBar scope={scope} history={history} takenAt={latest?.takenAt} />
      {latest &&
        (current.length === 0 ? (
          <EmptyState>{m.players_party_empty()}</EmptyState>
        ) : (
          <Mates mates={current} leaders={leaders} profiles={profiles} />
        ))}
      {previous.length > 0 && (
        <div className="pt-6">
          <SectionHeading
            title={m.players_party_previous()}
            count={previous.length}
          />
          <Mates mates={previous} leaders={[]} profiles={profiles} previous />
        </div>
      )}
      {current.length + previous.length > 0 && (
        <p className="text-[13px] text-dim">{m.players_party_dates_hint()}</p>
      )}
      {history.hasOlder && (
        <Button
          size="sm"
          disabled={history.loadingOlder}
          onClick={history.loadOlder}
        >
          {m.players_snapshot_load_older()}
        </Button>
      )}
    </section>
  )
}
