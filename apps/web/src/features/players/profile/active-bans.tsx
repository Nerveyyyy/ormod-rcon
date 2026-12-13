import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeading } from '@/components/ui/section-heading'
import { StateDot } from '@/components/ui/state-dot'
import { When } from '@/components/ui/when'
import { useAccess } from '@/features/auth/permissions'
import { LiftBanDialog } from '@/features/bans/ban-dialog'
import { allServersQueryOptions } from '@/features/servers/queries'
import { m } from '@/paraglide/messages.js'
import type { PlayerProfile } from '../queries'

interface Props {
  profile: PlayerProfile
}

export const ActiveBans = ({ profile }: Props): JSX.Element => {
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  const access = useAccess()
  const [lifting, setLifting] = useState<string | null>(null)
  const serverName = (id: string): string => {
    return (
      servers.find((server) => {
        return server.id === id
      })?.name ?? id
    )
  }

  return (
    <section aria-labelledby="player-bans">
      <SectionHeading
        id="player-bans"
        title={m.players_bans_title()}
        count={profile.bans.length}
      >
        <Link to="/bans" className="text-sm text-muted hover:text-fg">
          {m.home_bans_all()}
        </Link>
      </SectionHeading>
      {profile.bans.length === 0 ? (
        <EmptyState>{m.players_bans_empty()}</EmptyState>
      ) : (
        <ul className="mt-1 divide-y divide-line border-y border-line">
          {profile.bans.map((ban) => {
            const activeIds = ban.servers
              .filter((server) => {
                return server.status === 'active'
              })
              .map((server) => {
                return server.serverId
              })
            return (
              <li key={ban.id} className="space-y-2 py-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 text-[14.5px] font-medium break-words text-fg">
                    {ban.reason}
                  </p>
                  {activeIds.length > 0 &&
                    access.canEvery(activeIds, { ban: ['lift'] }) && (
                      <Button
                        variant="plain"
                        size="sm"
                        className="-mt-1.5 -mr-3 shrink-0"
                        onClick={() => {
                          setLifting(ban.id)
                        }}
                      >
                        {m.bans_lift_submit()}
                      </Button>
                    )}
                </div>
                <p className="text-[13.5px] text-muted">
                  <When iso={ban.createdAt} />
                  <span className="text-dim">
                    {' · '}
                    {ban.source === 'game'
                      ? m.players_ban_from_game()
                      : m.players_ban_from_panel()}
                  </span>
                </p>
                <ul className="space-y-1 text-[13.5px]">
                  {ban.scope === 'all' && (
                    <li className="text-muted">{m.scope_all_servers()}</li>
                  )}
                  {ban.servers.map((server) => {
                    const active = server.status === 'active'
                    return (
                      <li
                        key={server.serverId}
                        className="flex items-center justify-between gap-3"
                      >
                        <span className="truncate text-fg/90">
                          {serverName(server.serverId)}
                        </span>
                        <StateDot
                          tone={active ? 'bad' : 'offline'}
                          label={
                            active
                              ? m.players_ban_active()
                              : m.players_ban_lifted()
                          }
                          className="shrink-0 text-[13px]"
                        />
                      </li>
                    )
                  })}
                </ul>
              </li>
            )
          })}
        </ul>
      )}
      <LiftBanDialog
        banId={lifting}
        name={profile.name}
        onClose={() => {
          setLifting(null)
        }}
      />
    </section>
  )
}
