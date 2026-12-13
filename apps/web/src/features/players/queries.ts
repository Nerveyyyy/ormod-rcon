import type {
  ListPlayersQuery,
  PlayerPage as PlayerPageSchema,
  PlayerProfile as PlayerProfileSchema,
} from '@ormod/api/schemas/players'
import type {
  NoteList,
  Note as NoteSchema,
} from '@ormod/api/schemas/players/_steamId/notes'
import type {
  WatchBody,
  WatchedPage,
  WatchedPlayer,
} from '@ormod/api/schemas/players/watched'
import type {
  AlertPage,
  ChatPage,
  DeathPage,
} from '@ormod/api/schemas/servers/_serverId/logs'
import type {
  CombatLogSnapshot,
  InventorySnapshot,
  PartySnapshot,
  PlayerDataSnapshot,
} from '@ormod/api/schemas/servers/_serverId/players'
import {
  infiniteQueryOptions,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import type { z } from 'zod'
import { api } from '@/lib/api'
import type { PlayersSearch } from './search'

const PLAYERS_KEY = ['players'] as const

export type PlayerPage = z.output<typeof PlayerPageSchema>
export type Player = PlayerPage['items'][number]
export type PlayerFlag = Player['flags'][number]
export type PlayerProfile = z.output<typeof PlayerProfileSchema>
export type Note = z.output<typeof NoteSchema>
export type Watched = z.output<typeof WatchedPlayer>

const playerPath = (steamId: string): string => {
  return `/api/players/${encodeURIComponent(steamId)}`
}

const serverPlayerPath = (serverId: string, steamId: string): string => {
  return `/api/servers/${encodeURIComponent(serverId)}/players/${encodeURIComponent(steamId)}`
}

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

export const playersQueryOptions = (search: PlayersSearch) => {
  return infiniteQueryOptions({
    queryKey: [...PLAYERS_KEY, 'list', search],
    queryFn: ({ pageParam }) => {
      const query = {
        sort: search.sort,
        order: search.order,
        q: search.q || undefined,
        flag: search.flag.length > 0 ? search.flag : undefined,
        online: search.online === undefined ? undefined : String(search.online),
        serverId: search.serverId,
        cursor: pageParam,
      } satisfies Partial<z.input<typeof ListPlayersQuery>>
      return api<PlayerPage>('/api/players', { query })
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => {
      return page.nextCursor ?? undefined
    },
    select: (data) => {
      // the table keys rows by id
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

export const playerQueryOptions = (steamId: string) => {
  return queryOptions({
    queryKey: [...PLAYERS_KEY, 'detail', steamId],
    queryFn: () => {
      return api<PlayerProfile>(playerPath(steamId))
    },
  })
}

export const notesQueryOptions = (steamId: string) => {
  return queryOptions({
    queryKey: [...PLAYERS_KEY, 'notes', steamId],
    queryFn: async () => {
      const { items } = await api<z.output<typeof NoteList>>(
        `${playerPath(steamId)}/notes`
      )
      return items
    },
  })
}

// there is no single-entry read, so the list is searched by the steamId
export const watchQueryOptions = (steamId: string) => {
  return queryOptions({
    queryKey: [...PLAYERS_KEY, 'watch', steamId],
    queryFn: async () => {
      const page = await api<z.output<typeof WatchedPage>>(
        '/api/players/watched',
        { query: { q: steamId, limit: 100 } }
      )
      return (
        page.items.find((item) => {
          return item.steamId === steamId
        }) ?? null
      )
    },
  })
}

const useInvalidatePlayers = () => {
  const queryClient = useQueryClient()
  return (): Promise<void> => {
    return queryClient.invalidateQueries({ queryKey: PLAYERS_KEY })
  }
}

export const useAddNote = (steamId: string) => {
  const invalidate = useInvalidatePlayers()
  return useMutation({
    mutationFn: (body: string) => {
      return api<Note>(`${playerPath(steamId)}/notes`, {
        method: 'POST',
        body: { body },
      })
    },
    onSuccess: invalidate,
  })
}

export const useEditNote = (steamId: string) => {
  const invalidate = useInvalidatePlayers()
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) => {
      return api<Note>(
        `${playerPath(steamId)}/notes/${encodeURIComponent(id)}`,
        { method: 'PATCH', body: { body } }
      )
    },
    onSuccess: invalidate,
  })
}

export const useDeleteNote = (steamId: string) => {
  const invalidate = useInvalidatePlayers()
  return useMutation({
    mutationFn: (id: string) => {
      return api<undefined>(
        `${playerPath(steamId)}/notes/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      )
    },
    onSuccess: invalidate,
  })
}

export const useWatchPlayer = () => {
  const invalidate = useInvalidatePlayers()
  return useMutation({
    mutationFn: ({
      update,
      ...body
    }: z.input<typeof WatchBody> & { update: boolean }) => {
      if (update) {
        return api<Watched>(
          `/api/players/watched/${encodeURIComponent(body.steamId)}`,
          {
            method: 'PATCH',
            body: { reason: body.reason, serverIds: body.serverIds },
          }
        )
      }
      return api<Watched>('/api/players/watched', { method: 'POST', body })
    },
    onSuccess: invalidate,
  })
}

export const useUnwatchPlayer = () => {
  const invalidate = useInvalidatePlayers()
  return useMutation({
    mutationFn: (steamId: string) => {
      return api<undefined>(
        `/api/players/watched/${encodeURIComponent(steamId)}`,
        { method: 'DELETE' }
      )
    },
    onSuccess: invalidate,
  })
}

export interface Snapshots {
  data: z.output<typeof PlayerDataSnapshot>
  inventory: z.output<typeof InventorySnapshot>
  party: z.output<typeof PartySnapshot>
  'combat-log': z.output<typeof CombatLogSnapshot>
}

export type SnapshotKind = keyof Snapshots

// Asked for with a button and never refetched on its own: each read reaches
// the game. A refresh writes into the same cache entry.
export const snapshotQueryOptions = <K extends SnapshotKind>(
  serverId: string,
  steamId: string,
  kind: K
) => {
  return queryOptions({
    queryKey: [...PLAYERS_KEY, 'snapshot', serverId, steamId, kind],
    queryFn: () => {
      return api<Snapshots[K]>(`${serverPlayerPath(serverId, steamId)}/${kind}`)
    },
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  })
}

export const useRefreshSnapshot = <K extends SnapshotKind>(
  serverId: string,
  steamId: string,
  kind: K
) => {
  const queryClient = useQueryClient()
  const { queryKey } = snapshotQueryOptions(serverId, steamId, kind)
  return useMutation({
    mutationFn: () => {
      return api<Snapshots[K]>(
        `${serverPlayerPath(serverId, steamId)}/${kind}`,
        { query: { refresh: true } }
      )
    },
    onSuccess: (snapshot): void => {
      queryClient.setQueryData(queryKey, snapshot)
    },
  })
}

export interface Logs {
  deaths: z.output<typeof DeathPage>
  alerts: z.output<typeof AlertPage>
  chat: z.output<typeof ChatPage>
}

export type LogKind = keyof Logs

export const playerLogQueryOptions = <K extends LogKind>(
  serverId: string,
  steamId: string,
  kind: K,
  limit: number
) => {
  return queryOptions({
    queryKey: [...PLAYERS_KEY, 'log', serverId, steamId, kind, limit],
    queryFn: () => {
      return api<Logs[K]>(
        `/api/servers/${encodeURIComponent(serverId)}/${kind}`,
        { query: { steamId, limit } }
      )
    },
  })
}
