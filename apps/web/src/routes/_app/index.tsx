import { IconServer, IconUsers } from '@tabler/icons-react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import type { JSX } from 'react'
import { MetaItem, TitleStrip } from '@/components/ui/title-strip'
import { communityQueryOptions } from '@/features/community/queries'
import { NewestPlayers } from '@/features/home/newest-players'
import { OnlineNow } from '@/features/home/online-now'
import { RecentBans } from '@/features/home/recent-bans'
import { ServerList } from '@/features/home/server-list'
import {
  allServersQueryOptions,
  onlinePlayersQueryOptions,
} from '@/features/servers/queries'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const HomePage = (): JSX.Element => {
  const { data: community } = useQuery(communityQueryOptions)
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  const live = servers.filter((server) => {
    return server.status.state === 'online'
  })
  const online = useQueries({
    queries: live.map((server) => {
      return onlinePlayersQueryOptions(server.id)
    }),
    combine: (results) => {
      return results.reduce((sum, result) => {
        return sum + (result.data?.length ?? 0)
      }, 0)
    },
  })

  return (
    <>
      <TitleStrip
        size="large"
        title={community?.name ?? m.common_brand()}
        crumbs={[m.nav_community()]}
        meta={
          <>
            <MetaItem icon={IconServer}>
              {m.home_meta_servers({
                live: live.length,
                count: servers.length,
              })}
            </MetaItem>
            <MetaItem icon={IconUsers}>
              {m.home_meta_online({ count: online })}
            </MetaItem>
          </>
        }
      />
      <div className="grid gap-x-12 gap-y-10 px-5 pt-6 pb-12 nav:px-10 xl:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]">
        <div className="min-w-0 space-y-10">
          <OnlineNow servers={servers} />
          <NewestPlayers />
        </div>
        <div className="min-w-0 space-y-10">
          <ServerList servers={servers} />
          <RecentBans />
        </div>
      </div>
    </>
  )
}

export const Route = createFileRoute('/_app/')({
  component: HomePage,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_home()) }] }
  },
})
