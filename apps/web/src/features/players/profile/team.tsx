import { useInfiniteQuery, useQueries } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { FormError } from '@/components/ui/form-error'
import { SectionHeading } from '@/components/ui/section-heading'
import { StateDot } from '@/components/ui/state-dot'
import { DROP, TABLE, TD, TH, TR } from '@/components/ui/table'
import { When } from '@/components/ui/when'
import { errorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { FlagChips } from '../flags'
import type { PlayerProfile } from '../queries'
import { playerQueryOptions, teamsQueryOptions } from '../queries'
import type { TeamMember } from '../team-history'
import { teamHistory } from '../team-history'
import type { SnapshotScope } from './snapshots'
import { InlineSelect } from './snapshots'

const LeaderChip = (): JSX.Element => {
  return (
    <Chip className="h-[22px] px-2 text-[12.5px]">
      {m.players_team_leader()}
    </Chip>
  )
}

const PlayerLink = ({
  steamId,
  name,
}: {
  steamId: string
  name: string
}): JSX.Element => {
  return (
    <Link
      to="/players/$steamId"
      params={{ steamId }}
      className="truncate font-medium hover:underline"
    >
      {name}
    </Link>
  )
}

const Estimated = (): JSX.Element => {
  return (
    <span className="block text-[12.5px] text-dim">
      {m.players_session_inferred()}
    </span>
  )
}

const ShortWhen = ({ iso }: { iso: string }): JSX.Element => {
  return (
    <>
      <span className="max-nav:hidden">
        <When iso={iso} />
      </span>
      <span className="nav:hidden">
        <When iso={iso} short />
      </span>
    </>
  )
}

interface HereProps {
  members: TeamMember[]
  leaderSteamId: string
  profiles: Map<string, PlayerProfile>
}

const Here = ({ members, leaderSteamId, profiles }: HereProps): JSX.Element => {
  return (
    <table className={cn(TABLE, 'table-fixed')}>
      <thead>
        <tr>
          <th scope="col" className={cn(TH, 'w-[40%] nav:w-[26%]')}>
            {m.common_name()}
          </th>
          <th scope="col" className={cn(TH, DROP)}>
            {m.players_team_flags()}
          </th>
          <th scope="col" className={cn(TH, 'nav:w-[220px]')}>
            {m.players_team_joined()}
          </th>
          <th scope="col" className={cn(TH, 'nav:w-[220px]')}>
            {m.players_team_status()}
          </th>
        </tr>
      </thead>
      <tbody>
        {members.map((member) => {
          const profile = profiles.get(member.steamId)
          return (
            <tr key={member.id} className={TR}>
              <td className={TD}>
                <span className="flex min-w-0 items-center gap-2">
                  <PlayerLink steamId={member.steamId} name={member.name} />
                  {member.steamId === leaderSteamId && <LeaderChip />}
                </span>
              </td>
              <td className={cn(TD, DROP)}>
                {profile &&
                  (profile.flags.length > 0 ? (
                    <FlagChips flags={profile.flags} />
                  ) : (
                    <span className="text-dim">
                      {m.players_team_no_flags()}
                    </span>
                  ))}
              </td>
              <td className={cn(TD, 'text-[13.5px]')}>
                <ShortWhen iso={member.joinedAt} />
                {member.inferred && <Estimated />}
              </td>
              <td className={cn(TD, 'text-[13.5px]')}>
                {profile && (
                  <StateDot
                    tone={profile.online ? 'ok' : 'offline'}
                    label={
                      profile.online
                        ? m.players_online()
                        : m.players_team_offline()
                    }
                  />
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

const Left = ({ members }: { members: TeamMember[] }): JSX.Element => {
  return (
    <table className={cn(TABLE, 'table-fixed')}>
      <thead>
        <tr>
          <th scope="col" className={cn(TH, 'w-[40%]')}>
            {m.common_name()}
          </th>
          <th scope="col" className={cn(TH, 'nav:w-[220px]')}>
            {m.players_team_joined()}
          </th>
          <th scope="col" className={cn(TH, 'nav:w-[220px]')}>
            {m.players_team_left()}
          </th>
        </tr>
      </thead>
      <tbody>
        {members.map((member) => {
          return (
            <tr key={member.id} className={TR}>
              <td className={TD}>
                <PlayerLink steamId={member.steamId} name={member.name} />
              </td>
              <td className={cn(TD, 'text-[13.5px]')}>
                <ShortWhen iso={member.joinedAt} />
              </td>
              <td className={cn(TD, 'text-[13.5px]')}>
                {member.leftAt && <ShortWhen iso={member.leftAt} />}
                {member.inferred && <Estimated />}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

interface Props {
  scope: SnapshotScope
}

export const TeamTab = ({ scope }: Props): JSX.Element => {
  const { serverId, steamId } = scope
  const query = useInfiniteQuery(teamsQueryOptions(serverId, steamId))
  const { current, here, left, past } = useMemo(() => {
    const items = (query.data?.pages ?? []).flatMap((page) => {
      return page.items
    })
    return teamHistory(items, steamId)
  }, [query.data, steamId])
  const profiles = useQueries({
    queries: here.map((member) => {
      return playerQueryOptions(member.steamId)
    }),
    combine: (results) => {
      return new Map(
        results.flatMap((result) => {
          return result.data ? [[result.data.steamId, result.data]] : []
        })
      )
    },
  })

  return (
    <section aria-label={m.players_tab_team()} className="space-y-3">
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
      {current && (
        <Here
          members={here}
          leaderSteamId={current.leaderSteamId}
          profiles={profiles}
        />
      )}
      {query.data && !current && (
        <EmptyState>
          {past.length > 0 ? m.players_team_none_now() : m.players_team_none()}
        </EmptyState>
      )}
      {left.length > 0 && (
        <div className="pt-6">
          <SectionHeading
            title={m.players_team_left_title()}
            count={left.length}
          />
          <Left members={left} />
        </div>
      )}
      {past.length > 0 && (
        <div className="pt-6">
          <SectionHeading title={m.players_team_past()} count={past.length} />
          <table className={cn(TABLE, 'table-fixed')}>
            <thead>
              <tr>
                <th scope="col" className={cn(TH, 'w-[40%]')}>
                  {m.players_team_mates()}
                </th>
                <th scope="col" className={cn(TH, 'nav:w-[220px]')}>
                  {m.players_team_joined()}
                </th>
                <th scope="col" className={cn(TH, 'nav:w-[220px]')}>
                  {m.players_team_left()}
                </th>
              </tr>
            </thead>
            <tbody>
              {past.map(({ team, mates, disbanded }) => {
                return (
                  <tr key={team.id} className={TR}>
                    <td className={cn(TD, 'whitespace-normal')}>
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                        {team.leaderSteamId === steamId && (
                          <span className="text-dim">
                            {m.players_team_led_by_player()}
                          </span>
                        )}
                        {mates.length === 0 ? (
                          <span className="text-dim">
                            {m.players_team_alone()}
                          </span>
                        ) : (
                          mates.map((mate) => {
                            return (
                              <span
                                key={mate.steamId}
                                className="flex min-w-0 items-center gap-1.5"
                              >
                                <PlayerLink
                                  steamId={mate.steamId}
                                  name={mate.name}
                                />
                                {mate.steamId === team.leaderSteamId && (
                                  <LeaderChip />
                                )}
                              </span>
                            )
                          })
                        )}
                      </span>
                    </td>
                    <td className={cn(TD, 'text-[13.5px]')}>
                      <ShortWhen iso={team.joinedAt} />
                    </td>
                    <td className={cn(TD, 'text-[13.5px]')}>
                      {team.leftAt && <ShortWhen iso={team.leftAt} />}
                      {disbanded && (
                        <span className="block text-[12.5px] text-dim">
                          {m.players_team_disbanded()}
                        </span>
                      )}
                      {team.inferred && <Estimated />}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {query.hasNextPage && (
        <Button
          size="sm"
          disabled={query.isFetchingNextPage}
          onClick={() => {
            void query.fetchNextPage()
          }}
        >
          {m.players_snapshot_load_older()}
        </Button>
      )}
    </section>
  )
}
