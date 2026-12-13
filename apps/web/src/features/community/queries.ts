import type { Community as CommunitySchema } from '@ormod/api/schemas/community'
import { queryOptions } from '@tanstack/react-query'
import type { z } from 'zod'
import { api } from '@/lib/api'

const COMMUNITY_KEY = ['community'] as const

export type Community = z.output<typeof CommunitySchema>

export const communityQueryOptions = queryOptions({
  queryKey: COMMUNITY_KEY,
  queryFn: () => {
    return api<Community>('/api/community')
  },
  staleTime: 5 * 60_000,
})
