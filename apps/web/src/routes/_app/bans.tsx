import { useQuery } from '@tanstack/react-query'
import {
  createFileRoute,
  redirect,
  stripSearchParams,
} from '@tanstack/react-router'
import type { JSX } from 'react'
import { useCallback, useState } from 'react'
import { Button } from '@/components/ui/button'
import { TitleStrip } from '@/components/ui/title-strip'
import { canAnyInRoute, useAccess } from '@/features/auth/permissions'
import { BanFilters } from '@/features/bans/ban-filters'
import { BanPlayerDialog } from '@/features/bans/ban-player-dialog'
import { BansTable } from '@/features/bans/bans-table'
import type { BansSearch } from '@/features/bans/search'
import { bansSearch, bansSearchDefaults } from '@/features/bans/search'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { allServersQueryOptions } from '@/features/servers/queries'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const BansPage = (): JSX.Element => {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  const canBan = useAccess().canAny({ ban: ['create'] })
  const [banning, setBanning] = useState(false)
  const onChange = useCallback(
    (patch: Partial<BansSearch>) => {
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
        title={m.nav_bans()}
        crumbs={[<CommunityCrumb key="community" />, m.nav_bans()]}
        actions={
          canBan && (
            <Button
              variant="light"
              onClick={() => {
                setBanning(true)
              }}
            >
              {m.bans_new()}
            </Button>
          )
        }
      />
      <div className="flex min-h-0 flex-1 flex-col gap-4 px-5 pt-5 nav:px-10">
        <BanFilters search={search} servers={servers} onChange={onChange} />
        <BansTable
          search={search}
          servers={servers}
          onSortChange={onChange}
          className="min-h-[240px] flex-1 pb-6"
        />
      </div>
      <BanPlayerDialog
        open={banning}
        onClose={() => {
          setBanning(false)
        }}
      />
    </div>
  )
}

export const Route = createFileRoute('/_app/bans')({
  beforeLoad: async ({ context }) => {
    if (!(await canAnyInRoute(context.queryClient, { ban: ['read'] }))) {
      throw redirect({ to: '/' })
    }
  },
  validateSearch: bansSearch,
  search: { middlewares: [stripSearchParams(bansSearchDefaults)] },
  component: BansPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_bans()) }] }
  },
})
