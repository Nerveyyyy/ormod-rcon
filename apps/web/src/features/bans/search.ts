import { z } from 'zod'
import { listSearch } from '@/lib/list-search'

const list = listSearch({
  sort: ['createdAt'],
  defaultSort: 'createdAt',
  filters: {
    // undefined shows active and lifted bans
    active: z.boolean().optional().catch(undefined),
    source: z.enum(['panel', 'game']).optional().catch(undefined),
    serverId: z.string().optional().catch(undefined),
    steamId: z.string().optional().catch(undefined),
  },
})

// newest first unless the URL says otherwise
export const bansSearch = list.validateSearch.extend({
  order: z.enum(['asc', 'desc']).default('desc').catch('desc'),
})

export type BansSearch = z.output<typeof bansSearch>

export const bansSearchDefaults = { ...list.defaults, order: 'desc' as const }
