import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeading } from '@/components/ui/section-heading'
import { StateDot } from '@/components/ui/state-dot'
import { DROP, NUM, TABLE, TD, TH, TR } from '@/components/ui/table'
import { When } from '@/components/ui/when'
import { duration } from '@/lib/time'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import type { PlayerProfile } from '../queries'

interface Props {
  profile: PlayerProfile
}

export const Names = ({ profile }: Props): JSX.Element => {
  return (
    <section aria-labelledby="player-names">
      <SectionHeading
        id="player-names"
        title={m.players_names_title()}
        count={profile.names.length}
      />
      <ul className="mt-1 divide-y divide-line text-[14.5px]">
        {profile.names.map((name) => {
          return (
            <li
              key={name.name}
              className="flex items-baseline justify-between gap-4 py-2"
            >
              <span className="min-w-0 truncate font-medium">{name.name}</span>
              <span className="shrink-0 text-[13.5px]">
                <When iso={name.lastSeenAt} short />
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export const Ips = ({ profile }: Props): JSX.Element => {
  return (
    <section aria-labelledby="player-ips">
      <SectionHeading
        id="player-ips"
        title={m.players_ips_title()}
        count={profile.ips.length}
      />
      {profile.ips.length === 0 ? (
        <EmptyState>{m.players_ips_empty()}</EmptyState>
      ) : (
        <ul className="mt-1 divide-y divide-line text-[14.5px]">
          {profile.ips.map((ip) => {
            const info = ip.info
            const place = [info?.city, info?.country].filter(Boolean).join(', ')
            const network = info?.isp ?? info?.org
            return (
              <li key={ip.ip} className="space-y-1 py-2.5">
                <div className="flex items-baseline justify-between gap-4">
                  <span className="font-mono text-[13.5px]">{ip.ip}</span>
                  <span className="shrink-0 text-[13.5px]">
                    <When iso={ip.lastSeenAt} short />
                  </span>
                </div>
                {(place || network || info?.proxy || info?.hosting) && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] text-muted">
                    {place && <span>{place}</span>}
                    {network && <span className="text-dim">{network}</span>}
                    {info?.proxy && (
                      <Chip
                        tone="watch"
                        className="h-[22px] px-2 text-[12.5px]"
                      >
                        {m.players_ip_vpn()}
                      </Chip>
                    )}
                    {info?.hosting && (
                      <Chip
                        tone="watch"
                        className="h-[22px] px-2 text-[12.5px]"
                      >
                        {m.players_ip_hosting()}
                      </Chip>
                    )}
                    {info?.mobile && (
                      <Chip className="h-[22px] px-2 text-[12.5px]">
                        {m.players_ip_mobile()}
                      </Chip>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

export const Sessions = ({ profile }: Props): JSX.Element => {
  const now = Date.now()
  return (
    <section aria-labelledby="player-sessions">
      <SectionHeading
        id="player-sessions"
        title={m.players_sessions_title()}
        count={profile.counts.sessions}
      />
      {profile.sessions.length === 0 ? (
        <EmptyState>{m.players_sessions_empty()}</EmptyState>
      ) : (
        <table className={cn(TABLE, 'mt-1 table-fixed')}>
          <thead>
            <tr>
              <th scope="col" className={TH}>
                {m.home_column_server()}
              </th>
              <th scope="col" className={cn(TH, 'w-24 nav:w-28')}>
                {m.players_session_joined()}
              </th>
              <th scope="col" className={cn(TH, NUM, 'w-24')}>
                {m.players_session_length()}
              </th>
              <th scope="col" className={cn(TH, DROP, 'w-[28%]')}>
                {m.players_session_left()}
              </th>
            </tr>
          </thead>
          <tbody>
            {profile.sessions.map((session) => {
              const open = session.leftAt === null
              const end = session.leftAt
                ? new Date(session.leftAt).getTime()
                : now
              return (
                <tr key={session.id} className={TR}>
                  <td className={TD}>
                    <Link
                      to="/servers/$serverId"
                      params={{ serverId: session.serverId }}
                      className="hover:underline"
                    >
                      {session.serverName}
                    </Link>
                    {session.name !== profile.name && (
                      <span className="ml-2 text-[13.5px] text-dim">
                        {m.players_session_as({ name: session.name })}
                      </span>
                    )}
                  </td>
                  <td className={cn(TD, 'text-[13.5px]')}>
                    <When iso={session.joinedAt} short />
                  </td>
                  <td className={cn(TD, NUM, 'text-muted')}>
                    {open ? (
                      <StateDot tone="ok" label={m.players_online()} />
                    ) : (
                      duration(end - new Date(session.joinedAt).getTime())
                    )}
                  </td>
                  <td
                    className={cn(TD, DROP, 'text-[13.5px] text-dim')}
                    title={session.leaveReason ?? undefined}
                  >
                    {session.leaveReason ??
                      (session.inferred ? m.players_session_inferred() : null)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}
