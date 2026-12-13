import type { ListServersQuery, Server } from '@ormod/api/schemas/servers'
import { useInfiniteQuery } from '@tanstack/react-query'
import {
  createFileRoute,
  Link,
  stripSearchParams,
  useNavigate,
} from '@tanstack/react-router'
import { createColumnHelper } from '@tanstack/react-table'
import type { JSX } from 'react'
import { useCallback } from 'react'
import { z } from 'zod'
import type { ListSort, listFeatures } from '@/components/data-table/data-table'
import { DataTable } from '@/components/data-table/data-table'
import { SearchInput } from '@/components/data-table/search-input'
import { Button } from '@/components/ui/button'
import { useCan } from '@/features/auth/permissions'
import { serversInfiniteQueryOptions } from '@/features/servers/queries'
import { listSearch } from '@/lib/list-search'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

type ApiSort = ListServersQuery['sort']

// every sort the api accepts, so a new one fails the build until it is added
const SORTS = {
  name: true,
  host: true,
  port: true,
  createdAt: true,
} satisfies Record<ApiSort, true>

const SORT = Object.keys(SORTS) as [ApiSort, ...ApiSort[]]

const { validateSearch, defaults } = listSearch({
  sort: SORT,
  defaultSort: 'name',
  filters: { secure: z.boolean().optional().catch(undefined) },
})

const columnHelper = createColumnHelper<typeof listFeatures, Server>()

const columns = columnHelper.columns([
  columnHelper.accessor('name', {
    header: () => {
      return m.common_name()
    },
    size: 300,
  }),
  // sorts by host, the port only tells servers on one host apart
  columnHelper.accessor(
    (server) => {
      return `${server.host}:${server.port}`
    },
    {
      id: 'host',
      header: () => {
        return m.servers_column_address()
      },
      size: 300,
    }
  ),
  columnHelper.accessor('secure', {
    header: () => {
      return m.servers_column_secure()
    },
    enableSorting: false,
    size: 100,
    cell: (info) => {
      return info.getValue() ? m.common_yes() : m.common_no()
    },
  }),
])

const ServersPage = (): JSX.Element => {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const query = useInfiniteQuery(serversInfiniteQueryOptions(search))
  const canCreate = useCan({ server: ['create'] })

  const setQuery = useCallback(
    (q: string) => {
      void navigate({
        search: (prev) => {
          return { ...prev, q }
        },
        replace: true,
        resetScroll: false,
      })
    },
    [navigate]
  )
  const setSort = (sort: ListSort<ApiSort>): void => {
    void navigate({
      search: (prev) => {
        return { ...prev, ...sort }
      },
      resetScroll: false,
    })
  }

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex min-h-9 items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-foreground">
          {m.servers_title()}
        </h1>
        {canCreate && (
          <Button asChild>
            <Link to="/servers/new">{m.servers_add()}</Link>
          </Button>
        )}
      </div>
      <SearchInput
        value={search.q}
        onChange={setQuery}
        label={m.servers_search_label()}
        placeholder={m.servers_search_placeholder()}
        className="max-w-sm"
      />
      <DataTable
        label={m.servers_title()}
        columns={columns}
        query={query}
        sort={search}
        onSortChange={setSort}
        resetKey={JSON.stringify(search)}
        emptyMessage={search.q ? m.servers_empty_search() : m.servers_empty()}
        onRowClick={(server) => {
          void navigate({
            to: '/servers/$serverId',
            params: { serverId: server.id },
          })
        }}
        className="min-h-0 flex-1"
      />
    </div>
  )
}

export const Route = createFileRoute('/_app/servers/')({
  validateSearch,
  search: { middlewares: [stripSearchParams(defaults)] },
  component: ServersPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.servers_title()) }] }
  },
})
