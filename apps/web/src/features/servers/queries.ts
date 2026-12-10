import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import type {
  CreateServerBody,
  ListServersQuery,
  Server,
  ServerPage,
  UpdateServerBody,
} from '@ormod/api/schemas/servers'
import { api } from '@/lib/api'

const serversKey = ['servers'] as const

export type ServersSearch = Pick<
  ListServersQuery,
  'sort' | 'order' | 'secure'
> & {
  q: string
}

const serverPath = (id: string): string => {
  return `/api/servers/${encodeURIComponent(id)}`
}

export const serversInfiniteQueryOptions = (search: ServersSearch) => {
  return infiniteQueryOptions({
    queryKey: [...serversKey, 'list', search],
    queryFn: ({ pageParam }) => {
      return api<ServerPage>('/api/servers', {
        query: {
          sort: search.sort,
          order: search.order,
          q: search.q || undefined,
          secure: search.secure,
          cursor: pageParam || undefined,
        },
      })
    },
    initialPageParam: '',
    getNextPageParam: (page) => {
      return page.nextCursor ?? undefined
    },
    // a new sort or search keeps the old rows on screen until it loads
    placeholderData: keepPreviousData,
  })
}

export const serverQueryOptions = (id: string) => {
  return queryOptions({
    queryKey: [...serversKey, 'detail', id],
    queryFn: () => {
      return api<Server>(serverPath(id))
    },
  })
}

export const useCreateServer = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateServerBody) => {
      return api<Server>('/api/servers', { method: 'POST', body })
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({ queryKey: serversKey })
    },
  })
}

export const useUpdateServer = (id: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateServerBody) => {
      return api<Server>(serverPath(id), { method: 'PATCH', body })
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({ queryKey: serversKey })
    },
  })
}

export const useDeleteServer = (id: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => {
      return api<undefined>(serverPath(id), { method: 'DELETE' })
    },
    // marks only, an active refetch would 404 on the page being left
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({
        queryKey: serversKey,
        refetchType: 'none',
      })
    },
  })
}
