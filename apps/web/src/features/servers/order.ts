import type { Server } from '@ormod/api/schemas/servers'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import type { Live } from './queries'
import { allServersQueryOptions, liveQueryOptions } from './queries'

type State = Server['status']['state']
export type States = Partial<Record<string, State>>

// online first, then the ones that should be up and are not, then disabled
export const STATE_GROUP = {
  online: 0,
  connecting: 1,
  retrying: 1,
  auth_failed: 1,
  disabled: 2,
} satisfies Record<State, number>

interface Ordered {
  id: string
  name: string
  status: { state: State }
}

export const liveStates = (live: Live): States => {
  return Object.fromEntries(
    Object.entries(live).map(([id, entry]) => {
      return [id, entry.status?.state]
    })
  )
}

// the live status where there is one, else what the list holds
export const serverState = (server: Ordered, states: States): State => {
  return states[server.id] ?? server.status.state
}

export const sortServers = <T extends Ordered>(
  servers: readonly T[],
  states: States
): T[] => {
  return [...servers].sort((a, b) => {
    return (
      STATE_GROUP[serverState(a, states)] -
        STATE_GROUP[serverState(b, states)] ||
      a.name.localeCompare(b.name, undefined, { numeric: true })
    )
  })
}

export const useLiveStates = (): States => {
  const { data } = useQuery({ ...liveQueryOptions, select: liveStates })
  return data
}

// every server in the order the lists show them
export const useAllServers = (): Server[] => {
  const { data: servers } = useQuery(allServersQueryOptions)
  const states = useLiveStates()
  return useMemo(() => {
    return sortServers(servers ?? [], states)
  }, [servers, states])
}
