import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'
import {
  refreshShownPosition,
  snapshotQueryOptions,
} from '@/features/players/queries'

const { api } = vi.hoisted(() => {
  return { api: vi.fn() }
})

vi.mock('@/lib/api', async (original) => {
  return { ...(await original<typeof import('@/lib/api')>()), api }
})

afterEach(() => {
  api.mockReset()
})

const { queryKey } = snapshotQueryOptions('s1', 'p1', 'data')

it('reads past the cache once while the player is on show', async () => {
  const client = new QueryClient()
  client.setQueryData(queryKey, { fetchedAt: 'old' } as never)
  const stop = new QueryObserver(client, {
    queryKey,
    enabled: false,
  }).subscribe(() => {})
  api.mockResolvedValue({ fetchedAt: 'new' })
  // a disabled observer does not show anything
  await refreshShownPosition(client, 's1', 'p1')
  expect(api).not.toHaveBeenCalled()
  stop()

  const stopShown = new QueryObserver(client, {
    queryKey,
    staleTime: Number.POSITIVE_INFINITY,
  }).subscribe(() => {})
  await refreshShownPosition(client, 's1', 'p1')
  stopShown()
  expect(api).toHaveBeenCalledExactlyOnceWith(
    '/api/servers/s1/players/p1/data',
    { query: { refresh: true } }
  )
  expect(client.getQueryData(queryKey)).toEqual({ fetchedAt: 'new' })
})

it('reads nothing when no page shows the player', async () => {
  const client = new QueryClient()
  client.setQueryData(queryKey, { fetchedAt: 'old' } as never)
  await refreshShownPosition(client, 's1', 'p1')
  expect(api).not.toHaveBeenCalled()
})

it('keeps the old position when the read fails', async () => {
  const client = new QueryClient()
  client.setQueryData(queryKey, { fetchedAt: 'old' } as never)
  const stop = new QueryObserver(client, {
    queryKey,
    staleTime: Number.POSITIVE_INFINITY,
  }).subscribe(() => {})
  api.mockRejectedValue(new Error('gone'))
  await refreshShownPosition(client, 's1', 'p1')
  stop()
  expect(client.getQueryData(queryKey)).toEqual({ fetchedAt: 'old' })
})
