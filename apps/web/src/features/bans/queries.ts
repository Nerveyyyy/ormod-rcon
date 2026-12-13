import type {
  BanPage,
  BanResult,
  Ban as BanSchema,
  CreateBanBody,
  LiftBanBody,
  ListBansQuery,
} from '@ormod/api/schemas/bans'
import {
  infiniteQueryOptions,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import type { z } from 'zod'
import { api } from '@/lib/api'
import type { BansSearch } from './search'

export type Ban = BanSchema

const BANS_KEY = ['bans'] as const

// a ban changes the player's profile and flags as well as the ban lists
const useInvalidateBans = () => {
  const queryClient = useQueryClient()
  return async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: BANS_KEY }),
      queryClient.invalidateQueries({ queryKey: ['players'] }),
    ])
  }
}

export const useBanPlayer = () => {
  const invalidate = useInvalidateBans()
  return useMutation({
    mutationFn: (body: CreateBanBody) => {
      return api<BanResult>('/api/bans', { method: 'POST', body })
    },
    onSuccess: invalidate,
  })
}

export const useLiftBan = () => {
  const invalidate = useInvalidateBans()
  return useMutation({
    mutationFn: ({ banId, ...body }: LiftBanBody & { banId: string }) => {
      return api<BanResult>(`/api/bans/${encodeURIComponent(banId)}/lift`, {
        method: 'POST',
        body,
      })
    },
    onSuccess: invalidate,
  })
}

export const recentBansQueryOptions = (limit: number) => {
  return queryOptions({
    queryKey: [...BANS_KEY, 'recent', limit],
    queryFn: () => {
      return api<BanPage>('/api/bans', { query: { order: 'desc', limit } })
    },
  })
}

export const bansQueryOptions = (search: BansSearch) => {
  return infiniteQueryOptions({
    queryKey: [...BANS_KEY, 'list', search],
    queryFn: ({ pageParam }) => {
      const query = {
        order: search.order,
        q: search.q || undefined,
        active: search.active === undefined ? undefined : String(search.active),
        source: search.source,
        serverId: search.serverId,
        steamId: search.steamId,
        cursor: pageParam,
      } satisfies Partial<z.input<typeof ListBansQuery>>
      return api<BanPage>('/api/bans', { query })
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => {
      return page.nextCursor ?? undefined
    },
  })
}
