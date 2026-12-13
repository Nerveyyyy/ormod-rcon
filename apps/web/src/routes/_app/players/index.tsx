import { useQuery } from '@tanstack/react-query'
import {
  createFileRoute,
  redirect,
  stripSearchParams,
} from '@tanstack/react-router'
import type { JSX } from 'react'
import { useCallback } from 'react'
import { TitleStrip } from '@/components/ui/title-strip'
import { canAnyInRoute } from '@/features/auth/permissions'
import { PlayerFilters } from '@/features/players/player-filters'
import { PlayersTable } from '@/features/players/players-table'
import type { PlayersSearch } from '@/features/players/search'
import { playersSearch, playersSearchDefaults } from '@/features/players/search'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { allServersQueryOptions } from '@/features/servers/queries'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const PlayersPage = (): JSX.Element => {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  const onChange = useCallback(
    (patch: Partial<PlayersSearch>) => {
      void navigate({
        search: (prev) => {
          return { ...prev, ...patch }
        },
        replace: true,
        resetScroll: false,
      })
    },
    [navigate]
  )

  return (
    <div className="flex h-full flex-col">
      <TitleStrip
        title={m.nav_players()}
        crumbs={[<CommunityCrumb key="community" />, m.nav_players()]}
      />
      <div className="flex min-h-0 flex-1 flex-col gap-4 px-5 pt-5 nav:px-10">
        <PlayerFilters search={search} servers={servers} onChange={onChange} />
        <PlayersTable
          search={search}
          servers={servers}
          onSortChange={onChange}
          className="min-h-[240px] flex-1 pb-6"
        />
      </div>
    </div>
  )
}

export const Route = createFileRoute('/_app/players/')({
  beforeLoad: async ({ context }) => {
    if (!(await canAnyInRoute(context.queryClient, { player: ['read'] }))) {
      throw redirect({ to: '/' })
    }
  },
  validateSearch: playersSearch,
  search: { middlewares: [stripSearchParams(playersSearchDefaults)] },
  component: PlayersPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_players()) }] }
  },
})
