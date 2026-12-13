import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import type { PlayerPage } from '@/features/players/queries'
import { api } from '@/lib/api'

const SEEN_KEY = ['servers', 'seen'] as const
const NAMES_KEY = ['servers', 'names'] as const

// every player with a session on the server, online or not
export const seenPlayersQueryOptions = (serverId: string, q: string) => {
  return infiniteQueryOptions({
    queryKey: [...SEEN_KEY, serverId, q],
    queryFn: ({ pageParam }) => {
      return api<PlayerPage>('/api/players', {
        query: {
          serverId,
          q: q || undefined,
          limit: 50,
          cursor: pageParam,
        },
      })
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => {
      return last.nextCursor ?? undefined
    },
    select: (data) => {
      return {
        ...data,
        pages: data.pages.map((page) => {
          return {
            ...page,
            items: page.items.map((player) => {
              return { ...player, id: player.steamId }
            }),
          }
        }),
      }
    },
  })
}

// Names for the Steam IDs on a log row or an admin list, from the server's
// 100 most recent players. An older player shows as a short Steam ID.
export const playerNamesQueryOptions = (serverId: string) => {
  return queryOptions({
    queryKey: [...NAMES_KEY, serverId],
    queryFn: async () => {
      const page = await api<PlayerPage>('/api/players', {
        query: { serverId, limit: 100 },
      })
      return new Map(
        page.items.map((player) => {
          return [player.steamId, player.name] as const
        })
      )
    },
    staleTime: 60_000,
  })
}
