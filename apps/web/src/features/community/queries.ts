import type {
  Community as CommunitySchema,
  updateCommunitySchema,
} from '@ormod/api/schemas/community'
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import type { z } from 'zod'
import { api } from '@/lib/api'

const COMMUNITY_KEY = ['community'] as const

export type Community = z.output<typeof CommunitySchema>
export type UpdateCommunityBody = z.input<typeof updateCommunitySchema.body>

export const communityQueryOptions = queryOptions({
  queryKey: COMMUNITY_KEY,
  queryFn: () => {
    return api<Community>('/api/community')
  },
  staleTime: 5 * 60_000,
})

export const useUpdateCommunity = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateCommunityBody) => {
      return api<Community>('/api/community', { method: 'PATCH', body })
    },
    onSuccess: (community): void => {
      queryClient.setQueryData(COMMUNITY_KEY, community)
    },
  })
}
