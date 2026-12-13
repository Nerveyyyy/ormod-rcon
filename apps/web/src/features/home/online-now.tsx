import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeading } from '@/components/ui/section-heading'
import { TABLE, TD, TR } from '@/components/ui/table'
import { FlagChips } from '@/features/players/flags'
import { onlineServersLabel } from '@/features/players/online-servers'
import { allServersQueryOptions } from '@/features/servers/queries'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { onlineNowQueryOptions } from './queries'

// the title strip carries the total the servers report
export const OnlineNow = (): JSX.Element => {
  const { data, isPending } = useQuery(onlineNowQueryOptions)
  const players = data?.items ?? []
  const { data: servers = [] } = useQuery(allServersQueryOptions)

  return (
    <section aria-labelledby="home-online">
      <SectionHeading id="home-online" title={m.home_online_title()}>
        {data?.nextCursor && (
          <Link
            to="/players"
            search={{ online: true }}
            className="text-sm text-muted hover:text-fg"
          >
            {m.home_online_link()}
          </Link>
        )}
      </SectionHeading>
      {players.length === 0 ? (
        <EmptyState>
          {isPending ? m.common_loading() : m.home_online_empty()}
        </EmptyState>
      ) : (
        <table className={cn(TABLE, 'mt-1')}>
          <tbody>
            {players.map((player) => {
              return (
                <tr key={player.steamId} className={TR}>
                  <td className={cn(TD, 'max-w-0 w-full')}>
                    <span className="flex items-center gap-3">
                      <Link
                        to="/players/$steamId"
                        params={{ steamId: player.steamId }}
                        className="truncate font-medium hover:underline"
                      >
                        {player.name}
                      </Link>
                      <FlagChips flags={player.flags} />
                      {servers.length > 1 && (
                        <span
                          title={
                            onlineServersLabel(player.onlineServerIds, servers)
                              ?.title
                          }
                          className="ml-auto min-w-0 truncate text-[13.5px] text-dim"
                        >
                          {
                            onlineServersLabel(player.onlineServerIds, servers)
                              ?.text
                          }
                        </span>
                      )}
                    </span>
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
