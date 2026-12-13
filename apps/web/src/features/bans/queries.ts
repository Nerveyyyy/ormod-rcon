import type {
  BanPage,
  BanResult,
  CreateBanBody,
  LiftBanBody,
} from '@ormod/api/schemas/bans'
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { api } from '@/lib/api'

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
