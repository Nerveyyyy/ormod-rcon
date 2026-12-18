import type {
  ListPlayersQuery,
  PlayerCount as PlayerCountSchema,
  PlayerPage as PlayerPageSchema,
  PlayerProfile as PlayerProfileSchema,
} from '@ormod/api/schemas/players'
import type { PlayerBase as PlayerBaseSchema } from '@ormod/api/schemas/players/_steamId/bases'
import type { PlayerHit as PlayerHitSchema } from '@ormod/api/schemas/players/_steamId/hits'
import type {
  MuteBody,
  MuteList,
  UnmuteBody,
} from '@ormod/api/schemas/players/_steamId/mutes'
import type {
  NoteList,
  Note as NoteSchema,
} from '@ormod/api/schemas/players/_steamId/notes'
import type {
  WatchBody,
  WatchedPlayer,
} from '@ormod/api/schemas/players/watched'
import type {
  AlertPage,
  ChatPage,
  DeathPage,
} from '@ormod/api/schemas/servers/_serverId/logs'
import type {
  InventorySnapshot,
  PlayerDataSnapshot,
  PlayerSnapshot,
  PlayerTeam as PlayerTeamSchema,
} from '@ormod/api/schemas/servers/_serverId/players'
import type { QueryClient } from '@tanstack/react-query'
import {
  infiniteQueryOptions,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import type { z } from 'zod'
import { ApiError, api } from '@/lib/api'
import type { PlayersSearch } from './search'

const PLAYERS_KEY = ['players'] as const

export type PlayerPage = z.output<typeof PlayerPageSchema>
export type Player = PlayerPage['items'][number]
export type PlayerFlag = Player['flags'][number]
export type PlayerProfile = z.output<typeof PlayerProfileSchema>
type PlayerCount = z.output<typeof PlayerCountSchema>
export type Note = z.output<typeof NoteSchema>
export type Watched = z.output<typeof WatchedPlayer>
export type PlayerTeam = z.output<typeof PlayerTeamSchema>
export type PlayerHit = z.output<typeof PlayerHitSchema>
export type PlayerBase = z.output<typeof PlayerBaseSchema>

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

export const playerCountQueryOptions = queryOptions({
  queryKey: [...PLAYERS_KEY, 'count'],
  queryFn: () => {
    return api<PlayerCount>('/api/players/count')
  },
})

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
    // the lookup of a new address lands seconds after the join; a minute of
    // asking is enough, since lookups can be off
    refetchInterval: ({ state }) => {
      return state.data?.ips[0]?.info === null && state.dataUpdateCount < 12
        ? 5_000
        : false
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

export const watchQueryOptions = (steamId: string) => {
  return queryOptions({
    queryKey: [...PLAYERS_KEY, 'watch', steamId],
    queryFn: async () => {
      try {
        return await api<Watched>(
          `/api/players/watched/${encodeURIComponent(steamId)}`
        )
      } catch (err) {
        if (err instanceof ApiError && err.statusCode === 404) return null
        throw err
      }
    },
  })
}

export const mutesQueryOptions = (steamId: string) => {
  return queryOptions({
    queryKey: [...PLAYERS_KEY, 'mutes', steamId],
    queryFn: () => {
      return api<z.output<typeof MuteList>>(`${playerPath(steamId)}/mutes`)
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

export const useMutePlayer = (steamId: string) => {
  const invalidate = useInvalidatePlayers()
  return useMutation({
    mutationFn: (body: z.input<typeof MuteBody>) => {
      return api<z.output<typeof MuteList>>(`${playerPath(steamId)}/mutes`, {
        method: 'POST',
        body,
      })
    },
    onSuccess: invalidate,
  })
}

export const useUnmutePlayer = (steamId: string) => {
  const invalidate = useInvalidatePlayers()
  return useMutation({
    mutationFn: (body: z.input<typeof UnmuteBody>) => {
      return api<z.output<typeof MuteList>>(
        `${playerPath(steamId)}/mutes/lift`,
        { method: 'POST', body }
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
}

export type SnapshotKind = keyof Snapshots

export interface SnapshotRow<K extends SnapshotKind>
  extends Omit<z.output<typeof PlayerSnapshot>, 'kind' | 'data'> {
  data: Snapshots[K]['data']
}

const HISTORY_LIMIT = {
  data: 20,
  inventory: 30,
} satisfies Record<SnapshotKind, number>

export const snapshotHistoryQueryOptions = <K extends SnapshotKind>(
  serverId: string,
  steamId: string,
  kind: K
) => {
  return infiniteQueryOptions({
    queryKey: [...PLAYERS_KEY, 'snapshot-history', serverId, steamId, kind],
    queryFn: ({ pageParam }) => {
      return api<{ items: SnapshotRow<K>[]; nextCursor: string | null }>(
        `${serverPlayerPath(serverId, steamId)}/snapshots`,
        { query: { kind, limit: HISTORY_LIMIT[kind], cursor: pageParam } }
      )
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => {
      return page.nextCursor ?? undefined
    },
  })
}

export const teamsQueryOptions = (serverId: string, steamId: string) => {
  return infiniteQueryOptions({
    queryKey: [...PLAYERS_KEY, 'teams', serverId, steamId],
    queryFn: ({ pageParam }) => {
      return api<{ items: PlayerTeam[]; nextCursor: string | null }>(
        `${serverPlayerPath(serverId, steamId)}/teams`,
        { query: { limit: 50, cursor: pageParam } }
      )
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => {
      return page.nextCursor ?? undefined
    },
  })
}

export const hitsQueryOptions = (serverId: string, steamId: string) => {
  return infiniteQueryOptions({
    queryKey: [...PLAYERS_KEY, 'hits', serverId, steamId],
    queryFn: ({ pageParam }) => {
      return api<{ items: PlayerHit[]; nextCursor: string | null }>(
        `${playerPath(steamId)}/hits`,
        { query: { serverId, limit: 100, cursor: pageParam } }
      )
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => {
      return page.nextCursor ?? undefined
    },
  })
}

export const basesQueryOptions = (steamId: string) => {
  return infiniteQueryOptions({
    queryKey: [...PLAYERS_KEY, 'bases', steamId],
    queryFn: ({ pageParam }) => {
      return api<{ items: PlayerBase[]; nextCursor: string | null }>(
        `${playerPath(steamId)}/bases`,
        { query: { limit: 25, cursor: pageParam } }
      )
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => {
      return page.nextCursor ?? undefined
    },
  })
}

// Opening the player asks the game, the api answers from its cache for a
// minute. Nothing refetches while the page stays open.
export const snapshotQueryOptions = <K extends SnapshotKind>(
  serverId: string,
  steamId: string,
  kind: K
) => {
  return queryOptions({
    queryKey: [...PLAYERS_KEY, 'snapshot', serverId, steamId, kind],
    queryFn: async ({ client }) => {
      const snapshot = await api<Snapshots[K]>(
        `${serverPlayerPath(serverId, steamId)}/${kind}`
      )
      // the read may have stored a row
      void client.invalidateQueries({
        queryKey: snapshotHistoryQueryOptions(serverId, steamId, kind).queryKey,
      })
      return snapshot
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  })
}

// asks the game past the api's cache
const refreshSnapshot = async <K extends SnapshotKind>(
  queryClient: QueryClient,
  serverId: string,
  steamId: string,
  kind: K
): Promise<void> => {
  const snapshot = await api<Snapshots[K]>(
    `${serverPlayerPath(serverId, steamId)}/${kind}`,
    { query: { refresh: true } }
  )
  queryClient.setQueryData(
    snapshotQueryOptions(serverId, steamId, kind).queryKey,
    snapshot
  )
  await queryClient.invalidateQueries({
    queryKey: snapshotHistoryQueryOptions(serverId, steamId, kind).queryKey,
  })
}

// After a command moved the player. Only a page that shows them reads again.
export const refreshShownPosition = async (
  queryClient: QueryClient,
  serverId: string,
  steamId: string
): Promise<void> => {
  const { queryKey } = snapshotQueryOptions(serverId, steamId, 'data')
  if (!queryClient.getQueryCache().find({ queryKey, type: 'active' })) return
  try {
    await refreshSnapshot(queryClient, serverId, steamId, 'data')
  } catch {
    // the move worked, the page keeps the last position it read
  }
}

export const useRefreshSnapshot = <K extends SnapshotKind>(
  serverId: string,
  steamId: string,
  kind: K
) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => {
      return refreshSnapshot(queryClient, serverId, steamId, kind)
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
        `/api/servers/${encodeURIComponent(serverId)}/logs/${kind}`,
        { query: { steamId, limit } }
      )
    },
  })
}
