import type { Server } from '@ormod/api/schemas/servers'
import { useQueries } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeading } from '@/components/ui/section-heading'
import { DROP, NUM, TABLE, TD, TH, TR } from '@/components/ui/table'
import { onlinePlayersQueryOptions } from '@/features/servers/queries'
import { duration } from '@/lib/time'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'

const SHOWN = 12

interface Props {
  servers: Server[]
}

// every server's open sessions in one list, newest join first
export const OnlineNow = ({ servers }: Props): JSX.Element => {
  const [all, setAll] = useState(false)
  const online = servers.filter((server) => {
    return server.status.state === 'online'
  })
  const results = useQueries({
    queries: online.map((server) => {
      return onlinePlayersQueryOptions(server.id)
    }),
  })
  const players = results
    .flatMap((result, index) => {
      const server = online[index]
      return (result.data ?? []).map((player) => {
        return { ...player, serverName: server?.name ?? '' }
      })
    })
    .sort((a, b) => {
      return b.joinedAt.localeCompare(a.joinedAt)
    })
  const pending = results.some((result) => {
    return result.isPending
  })
  const now = Date.now()
  const rows = all ? players : players.slice(0, SHOWN)

  return (
    <section aria-labelledby="home-online">
      <SectionHeading
        id="home-online"
        title={m.home_online_title()}
        count={pending ? undefined : players.length}
      />
      {players.length === 0 ? (
        <EmptyState>
          {pending ? m.common_loading() : m.home_online_empty()}
        </EmptyState>
      ) : (
        <>
          <table className={cn(TABLE, 'mt-1 table-fixed')}>
            <thead>
              <tr>
                <th scope="col" className={TH}>
                  {m.common_name()}
                </th>
                {servers.length > 1 && (
                  <th scope="col" className={cn(TH, DROP, 'w-[34%]')}>
                    {m.home_column_server()}
                  </th>
                )}
                <th scope="col" className={cn(TH, NUM, 'w-28')}>
                  {m.home_column_online_for()}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((player) => {
                return (
                  <tr
                    key={`${player.serverName}-${player.steamId}`}
                    className={TR}
                  >
                    <td className={TD}>
                      <Link
                        to="/players/$steamId"
                        params={{ steamId: player.steamId }}
                        className="font-medium hover:underline"
                      >
                        {player.name}
                      </Link>
                    </td>
                    {servers.length > 1 && (
                      <td className={cn(TD, DROP, 'text-muted')}>
                        {player.serverName}
                      </td>
                    )}
                    <td className={cn(TD, NUM, 'text-muted')}>
                      {duration(now - new Date(player.joinedAt).getTime())}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {players.length > SHOWN && (
            <Button
              variant="plain"
              size="sm"
              className="mt-2 -ml-3"
              onClick={() => {
                setAll(!all)
              }}
            >
              {all
                ? m.home_online_fewer()
                : m.home_online_all({ count: players.length })}
            </Button>
          )}
        </>
      )}
    </section>
  )
}
