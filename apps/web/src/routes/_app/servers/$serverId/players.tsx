import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, stripSearchParams } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useCallback } from 'react'
import { z } from 'zod'
import { SearchInput } from '@/components/data-table/search-input'
import { Tabs } from '@/components/ui/tabs'
import { TitleStrip } from '@/components/ui/title-strip'
import { serverCrumbs } from '@/features/servers/crumbs'
import { OnlineList } from '@/features/servers/players/online-list'
import { SeenList } from '@/features/servers/players/seen-list'
import {
  onlinePlayersQueryOptions,
  serverQueryOptions,
} from '@/features/servers/queries'
import { useServerStream } from '@/features/servers/use-server-stream'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const Page = (): JSX.Element => {
  const { serverId } = Route.useParams()
  const { tab, q } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { data: server } = useSuspenseQuery(serverQueryOptions(serverId))
  const { data: online } = useQuery(onlinePlayersQueryOptions(serverId))
  useServerStream(serverId)

  const setQ = useCallback(
    (next: string): void => {
      void navigate({
        search: (prev) => {
          return { ...prev, q: next }
        },
        replace: true,
        resetScroll: false,
      })
    },
    [navigate]
  )

  return (
    <>
      <TitleStrip
        title={m.nav_server_players()}
        crumbs={serverCrumbs(serverId, m.nav_server_players())}
      />
      <div className="space-y-4 px-5 pt-4 pb-12 nav:px-10">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <Tabs
            label={m.nav_server_players()}
            className="min-w-0 flex-1 basis-72"
            value={tab}
            tabs={[
              {
                id: 'online',
                label: m.players_tab_online(),
                count: online?.length,
              },
              { id: 'seen', label: m.players_tab_seen() },
            ]}
            onChange={(next) => {
              void navigate({
                search: (prev) => {
                  return { ...prev, tab: next }
                },
                resetScroll: false,
              })
            }}
          />
          <SearchInput
            value={q}
            onChange={setQ}
            label={m.players_search()}
            placeholder={m.players_search()}
            className="w-full nav:w-72"
          />
        </div>
        {tab === 'online' ? (
          <OnlineList
            serverId={serverId}
            connected={server.status.state === 'online'}
            q={q}
          />
        ) : (
          <SeenList serverId={serverId} q={q} />
        )}
      </div>
    </>
  )
}

export const Route = createFileRoute('/_app/servers/$serverId/players')({
  validateSearch: z.object({
    tab: z.enum(['online', 'seen']).default('online').catch('online'),
    q: z.coerce.string().default('').catch(''),
  }),
  search: { middlewares: [stripSearchParams({ tab: 'online', q: '' })] },
  component: Page,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_server_players()) }] }
  },
})
