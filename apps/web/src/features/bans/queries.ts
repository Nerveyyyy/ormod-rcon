import type { BanPage } from '@ormod/api/schemas/bans'
import { queryOptions } from '@tanstack/react-query'
import { api } from '@/lib/api'

const BANS_KEY = ['bans'] as const

export const recentBansQueryOptions = (limit: number) => {
  return queryOptions({
    queryKey: [...BANS_KEY, 'recent', limit],
    queryFn: () => {
      return api<BanPage>('/api/bans', { query: { order: 'desc', limit } })
    },
  })
}
