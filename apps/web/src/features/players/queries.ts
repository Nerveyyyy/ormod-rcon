import type {
  ListPlayersQuery,
  PlayerPage as PlayerPageSchema,
} from '@ormod/api/schemas/players'
import { queryOptions } from '@tanstack/react-query'
import type { z } from 'zod'
import { api } from '@/lib/api'

const PLAYERS_KEY = ['players'] as const

export type PlayerPage = z.output<typeof PlayerPageSchema>
export type Player = PlayerPage['items'][number]
export type PlayerFlag = Player['flags'][number]

export const newestPlayersQueryOptions = (limit: number) => {
  const query = {
    sort: 'firstSeenAt',
    order: 'desc',
    limit,
  } satisfies Partial<z.input<typeof ListPlayersQuery>>
  return queryOptions({
    queryKey: [...PLAYERS_KEY, 'newest', limit],
    queryFn: () => {
      return api<PlayerPage>('/api/players', { query })
    },
  })
}
