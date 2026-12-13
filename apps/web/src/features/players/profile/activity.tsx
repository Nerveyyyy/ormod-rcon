import { useQueries } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX, ReactNode } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeading } from '@/components/ui/section-heading'
import { shortSteamId } from '@/components/ui/steam-id'
import { When } from '@/components/ui/when'
import { m } from '@/paraglide/messages.js'
import type { LogKind, Logs, PlayerProfile } from '../queries'
import { playerLogQueryOptions } from '../queries'

const SHOWN = 5

// the tab on the server's logs page for each kind
const LOG_TAB = {
  deaths: 'deaths',
  alerts: 'anticheat',
  chat: 'chat',
} as const satisfies Record<LogKind, string>

type Item<K extends LogKind> = Logs[K]['items'][number]

interface Server {
  id: string
  name: string
}

const useLog = <K extends LogKind>(
  servers: Server[],
  steamId: string,
  kind: K
) => {
  return useQueries({
    queries: servers.map((server) => {
      return playerLogQueryOptions(server.id, steamId, kind, SHOWN)
    }),
    combine: (results) => {
      return {
        pending: results.some((result) => {
          return result.isPending
        }),
        items: results
          .flatMap((result) => {
            return (result.data?.items ?? []) as Item<K>[]
          })
          .sort((a, b) => {
            return b.occurredAt.localeCompare(a.occurredAt)
          })
          .slice(0, SHOWN),
      }
    },
  })
}

const PlayerLink = ({
  steamId,
  name,
}: {
  steamId: string
  name: string | null
}): JSX.Element => {
  return (
    <Link
      to="/players/$steamId"
      params={{ steamId }}
      className={
        name
          ? 'font-medium hover:underline'
          : 'font-mono text-[13px] hover:underline'
      }
    >
      {name ?? shortSteamId(steamId)}
    </Link>
  )
}

interface ListProps<K extends LogKind> {
  id: string
  title: string
  kind: K
  servers: Server[]
  steamId: string
  empty: string
  render: (item: Item<K>) => ReactNode
}

const LogList = <K extends LogKind>({
  id,
  title,
  kind,
  servers,
  steamId,
  empty,
  render,
}: ListProps<K>): JSX.Element => {
  const { pending, items } = useLog(servers, steamId, kind)
  const named = new Map(
    servers.map((server) => {
      return [server.id, server.name]
    })
  )

  return (
    <div>
      <SectionHeading id={id} title={title} />
      {items.length === 0 ? (
        <EmptyState>{pending ? m.common_loading() : empty}</EmptyState>
      ) : (
        <ul aria-labelledby={id} className="mt-1 divide-y divide-line">
          {items.map((item) => {
            return (
              <li
                key={item.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 py-2 text-[14.5px]"
              >
                <span className="min-w-0 break-words">{render(item)}</span>
                <span className="text-right text-[13px] whitespace-nowrap">
                  <When iso={item.occurredAt} short />
                  {servers.length > 1 && (
                    <span className="block max-w-[140px] truncate text-dim">
                      {named.get(item.serverId)}
                    </span>
                  )}
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {items.length > 0 && (
        <span className="mt-2 flex min-w-0 flex-wrap gap-x-4 gap-y-1 text-sm">
          {servers.slice(0, 3).map((server) => {
            return (
              <Link
                key={server.id}
                to="/servers/$serverId/logs"
                params={{ serverId: server.id }}
                search={{ tab: LOG_TAB[kind], steamId }}
                className="max-w-[220px] truncate text-muted hover:text-fg"
              >
                {servers.length > 1
                  ? m.players_activity_more_on({ server: server.name })
                  : m.players_activity_more()}
              </Link>
            )
          })}
        </span>
      )}
    </div>
  )
}

interface Props {
  profile: PlayerProfile
}

export const Activity = ({ profile }: Props): JSX.Element => {
  const servers: Server[] = []
  for (const session of profile.sessions) {
    if (
      !servers.some((server) => {
        return server.id === session.serverId
      })
    ) {
      servers.push({ id: session.serverId, name: session.serverName })
    }
  }
  const steamId = profile.steamId

  return (
    <section aria-labelledby="player-activity" className="space-y-6">
      <h2 id="player-activity" className="sr-only">
        {m.players_activity_title()}
      </h2>
      <LogList
        id="player-alerts"
        title={m.players_activity_alerts()}
        kind="alerts"
        servers={servers}
        steamId={steamId}
        empty={m.players_activity_alerts_empty()}
        render={(alert) => {
          return <span className="text-watch">{alert.violation}</span>
        }}
      />
      <LogList
        id="player-deaths"
        title={m.players_activity_deaths()}
        kind="deaths"
        servers={servers}
        steamId={steamId}
        empty={m.players_activity_deaths_empty()}
        render={(death) => {
          const weapon = death.weapon ? ` · ${death.weapon}` : ''
          const extra = `${weapon}${death.headshot ? ` · ${m.players_death_headshot()}` : ''}`
          if (death.steamId !== steamId) {
            return (
              <>
                {m.players_death_killed()}{' '}
                <PlayerLink steamId={death.steamId} name={death.name} />
                <span className="text-dim">{extra}</span>
              </>
            )
          }
          const by = death.killerName ?? death.killer
          return (
            <>
              {by
                ? m.players_death_killed_by({ killer: by })
                : m.players_death_died({ cause: death.cause })}
              <span className="text-dim">{extra}</span>
            </>
          )
        }}
      />
      <LogList
        id="player-chat"
        title={m.players_activity_chat()}
        kind="chat"
        servers={servers}
        steamId={steamId}
        empty={m.players_activity_chat_empty()}
        render={(chat) => {
          return (
            <>
              <span className="mr-2 text-[13px] text-dim">{chat.channel}</span>
              {chat.message}
            </>
          )
        }}
      />
    </section>
  )
}
