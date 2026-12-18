import {
  IconActivity,
  IconFingerprint,
  IconServer,
  IconUsers,
} from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { DENSE_FROM } from '@/components/layout/sidebar'
import { EmptyState } from '@/components/ui/empty-state'
import { StateDot } from '@/components/ui/state-dot'
import { MetaItem, TitleStrip } from '@/components/ui/title-strip'
import { useAccess } from '@/features/auth/permissions'
import { communityQueryOptions } from '@/features/community/queries'
import { NewestPlayers } from '@/features/home/newest-players'
import { OnlineNow } from '@/features/home/online-now'
import { RecentBans } from '@/features/home/recent-bans'
import {
  HEALTH_LABEL,
  HEALTH_TEXT,
  ServerList,
} from '@/features/home/server-list'
import type { ServerRow } from '@/features/home/server-rows'
import { playersOnline, toRows } from '@/features/home/server-rows'
import { playerCountQueryOptions } from '@/features/players/queries'
import { STATE_LABEL, STATE_TONE } from '@/features/servers/connection-state'
import { frameHealth } from '@/features/servers/frame-health'
import {
  allServersQueryOptions,
  liveQueryOptions,
} from '@/features/servers/queries'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

// one server is the community, so its live facts lead the page
const ServerMeta = ({ row }: { row: ServerRow }): JSX.Element => {
  const { info } = row
  const health = info && frameHealth(info.frameMs, info.targetFps)
  return (
    <>
      <MetaItem icon={IconServer}>
        <Link
          to="/servers/$serverId"
          params={{ serverId: row.id }}
          className="underline-offset-4 hover:underline"
        >
          {row.name}
        </Link>
      </MetaItem>
      <StateDot
        tone={STATE_TONE[row.state]}
        label={STATE_LABEL[row.state]()}
        live={row.state === 'online'}
      />
      {info && (
        <MetaItem icon={IconUsers}>
          {row.maxPlayers
            ? m.home_meta_players({
                players: info.players,
                max: row.maxPlayers,
              })
            : m.home_meta_online({ count: info.players })}
        </MetaItem>
      )}
      {info && health && (
        <MetaItem icon={IconActivity}>
          <span className={health === 'ok' ? undefined : HEALTH_TEXT[health]}>
            {m.home_meta_health({
              health: HEALTH_LABEL[health](),
              fps: Math.round(info.fps),
            })}
          </span>
        </MetaItem>
      )}
    </>
  )
}

const HomePage = (): JSX.Element => {
  const { data: community } = useQuery(communityQueryOptions)
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  const { data: live } = useQuery(liveQueryOptions)
  const rows = toRows(servers, live)
  const connected = rows.filter((row) => {
    return row.state === 'online'
  }).length
  const reporting = rows.some((row) => {
    return row.info !== null
  })
  const online = playersOnline(rows)
  const single = rows.length === 1 ? rows[0] : undefined
  const dense = rows.length >= DENSE_FROM
  // a member with no server role would only get 403s from the sections
  const access = useAccess()
  const seesServers = access.canAny({ server: ['read'] })
  const { data: seen } = useQuery({
    ...playerCountQueryOptions,
    enabled: access.canAny({ player: ['read'] }),
  })

  return (
    <>
      <TitleStrip
        size="large"
        title={community?.name ?? m.common_brand()}
        crumbs={[m.nav_community()]}
        meta={
          <>
            {single ? (
              <ServerMeta row={single} />
            ) : (
              <>
                <MetaItem icon={IconServer}>
                  {m.home_meta_servers({
                    live: connected,
                    count: rows.filter((row) => {
                      return row.state !== 'disabled'
                    }).length,
                  })}
                </MetaItem>
                {reporting && (
                  <MetaItem icon={IconUsers}>
                    {m.home_meta_online({ count: online })}
                  </MetaItem>
                )}
              </>
            )}
            {seen && (
              <MetaItem icon={IconFingerprint}>
                {m.home_meta_seen({ count: seen.count })}
              </MetaItem>
            )}
          </>
        }
      />
      {seesServers ? (
        <div className="grid gap-x-12 gap-y-10 px-5 pt-6 pb-12 nav:px-10 xl:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]">
          {/* many servers take the wide column, a few sit beside the players */}
          <div className="min-w-0 space-y-10">
            {dense ? <ServerList rows={rows} dense /> : <OnlineNow />}
            <NewestPlayers />
          </div>
          <div className="min-w-0 space-y-10">
            {dense && <OnlineNow />}
            {!single && !dense && <ServerList rows={rows} />}
            <RecentBans />
          </div>
        </div>
      ) : (
        <EmptyState className="px-5 pt-6 nav:px-10">
          {m.home_no_access()}
        </EmptyState>
      )}
    </>
  )
}

export const Route = createFileRoute('/_app/')({
  component: HomePage,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_home()) }] }
  },
})
