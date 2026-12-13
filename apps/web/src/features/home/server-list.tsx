import type { Server } from '@ormod/api/schemas/servers'
import { useQueries } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeading } from '@/components/ui/section-heading'
import { StateDot } from '@/components/ui/state-dot'
import { NUM, TABLE, TD, TR } from '@/components/ui/table'
import { STATE_LABEL, STATE_TONE } from '@/features/servers/connection-state'
import { onlinePlayersQueryOptions } from '@/features/servers/queries'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'

interface Props {
  servers: Server[]
}

export const ServerList = ({ servers }: Props): JSX.Element => {
  const online = useQueries({
    queries: servers.map((server) => {
      return {
        ...onlinePlayersQueryOptions(server.id),
        enabled: server.status.state === 'online',
      }
    }),
  })

  return (
    <section aria-labelledby="home-servers">
      <SectionHeading
        id="home-servers"
        title={m.nav_servers()}
        count={servers.length}
      />
      {servers.length === 0 ? (
        <EmptyState>{m.servers_empty()}</EmptyState>
      ) : (
        <table className={cn(TABLE, 'mt-1')}>
          <tbody>
            {servers.map((server, index) => {
              const state = server.status.state
              const count = online[index]?.data?.length
              return (
                <tr key={server.id} className={TR}>
                  <td className={cn(TD, 'max-w-0 w-full')}>
                    <Link
                      to="/servers/$serverId"
                      params={{ serverId: server.id }}
                      className="font-medium hover:underline"
                    >
                      {server.name}
                    </Link>
                  </td>
                  <td className={cn(TD, 'text-[13.5px]')}>
                    <StateDot
                      tone={STATE_TONE[state]}
                      label={STATE_LABEL[state]()}
                      live={state === 'online'}
                    />
                  </td>
                  <td className={cn(TD, NUM, 'text-muted')}>
                    {state === 'online' && count !== undefined
                      ? m.home_server_online({ count })
                      : null}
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
