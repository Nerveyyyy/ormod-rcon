import type { ListPlayersQuery } from '@ormod/api/schemas/players'
import { queryOptions } from '@tanstack/react-query'
import type { z } from 'zod'
import type { PlayerPage } from '@/features/players/queries'
import { api } from '@/lib/api'

const HOME_KEY = ['home'] as const

const ONLINE_SHOWN = 12

// one call for every server, the rows carry flags but not the server
export const onlineNowQueryOptions = queryOptions({
  queryKey: [...HOME_KEY, 'online'],
  queryFn: () => {
    const query = {
      online: 'true',
      sort: 'lastSeenAt',
      order: 'desc',
      limit: ONLINE_SHOWN,
    } satisfies Partial<z.input<typeof ListPlayersQuery>>
    return api<PlayerPage>('/api/players', { query })
  },
  refetchInterval: 30_000,
})
