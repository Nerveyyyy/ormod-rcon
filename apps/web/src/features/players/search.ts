import { z } from 'zod'
import { listSearch } from '@/lib/list-search'
import type { PlayerFlag } from './queries'

// every flag the api knows, worst first: the order of the filter chips and
// of the flags on a row
export const PLAYER_FLAGS = [
  'game_bans',
  'shared_ip_with_banned',
  'shared_base_with_banned',
  'anticheat',
  'vpn',
  'new_account',
  'private_profile',
  'watched',
] as const satisfies readonly PlayerFlag[]

const isFlag = (value: unknown): value is PlayerFlag => {
  return PLAYER_FLAGS.includes(value as PlayerFlag)
}

const list = listSearch({
  sort: ['lastSeenAt', 'firstSeenAt', 'name'],
  defaultSort: 'lastSeenAt',
  filters: {
    // one flag or several; unknown ones drop out instead of failing the page
    flag: z
      .union([z.array(z.string()), z.string()])
      .optional()
      .catch(undefined)
      .transform((value): PlayerFlag[] => {
        return [...new Set([value ?? []].flat().filter(isFlag))]
      }),
    online: z.boolean().optional().catch(undefined),
    serverId: z.string().optional().catch(undefined),
  },
})

// newest activity first unless the URL says otherwise
export const playersSearch = list.validateSearch.extend({
  order: z.enum(['asc', 'desc']).default('desc').catch('desc'),
})

export type PlayersSearch = z.output<typeof playersSearch>

export const playersSearchDefaults = {
  ...list.defaults,
  order: 'desc' as const,
  flag: [] as PlayerFlag[],
}
