import type { Server } from '@ormod/api/schemas/servers'
import { frameHealth } from '@/features/servers/frame-health'
import { liveStates, STATE_GROUP, serverState } from '@/features/servers/order'
import type { Live, ServerInfo } from '@/features/servers/queries'

export interface ServerRow {
  id: string
  name: string
  state: Server['status']['state']
  info: ServerInfo | null
  maxPlayers: number | null
}

export type ServerSort = 'health' | 'name' | 'players'

export const toRows = (servers: Server[], live: Live): ServerRow[] => {
  const states = liveStates(live)
  return servers.map((server) => {
    const info = live[server.id]?.info ?? null
    const state = serverState(server, states)
    return {
      id: server.id,
      name: server.name,
      state,
      info: state === 'online' ? info : null,
      maxPlayers: info?.maxPlayers ?? server.maxPlayers,
    }
  })
}

// disabled is a choice, not a problem, so it goes last
const STATE_RANK = {
  auth_failed: 0,
  retrying: 1,
  connecting: 4,
  online: 5,
  disabled: 6,
} satisfies Record<ServerRow['state'], number>

const HEALTH_RANK = { bad: 2, watch: 3, ok: 5 } as const

const problemRank = (row: ServerRow): number => {
  if (row.state !== 'online' || !row.info) return STATE_RANK[row.state]
  return HEALTH_RANK[frameHealth(row.info.frameMs, row.info.targetFps)]
}

const byName = (a: ServerRow, b: ServerRow): number => {
  return a.name.localeCompare(b.name, undefined, { numeric: true })
}

// a health band must hold this long before the list re-sorts for it
export const SETTLE_MS = 30_000

export interface Settled {
  rank: number
  online: boolean
  pending: number
  since: number
}

// A connection state change moves a server at once. Health crossing a band
// waits until the new band has held for SETTLE_MS, so a flapping frame time
// does not reshuffle the list every 5 s.
export const settleRanks = (
  prev: Map<string, Settled>,
  rows: ServerRow[],
  now: number
): Map<string, Settled> => {
  const next = new Map<string, Settled>()
  for (const row of rows) {
    const rank = problemRank(row)
    const online = row.state === 'online' && row.info !== null
    const old = prev.get(row.id)
    if (!old || !online || !old.online || rank === old.rank) {
      next.set(row.id, { rank, online, pending: rank, since: now })
    } else if (rank !== old.pending) {
      next.set(row.id, { ...old, pending: rank, since: now })
    } else if (now - old.since >= SETTLE_MS) {
      next.set(row.id, { rank, online, pending: rank, since: now })
    } else next.set(row.id, old)
  }
  return next
}

export interface SortKeys {
  rank?: Map<string, number>
  players?: Map<string, number>
}

export const sortRows = (
  rows: ServerRow[],
  sort: ServerSort,
  keys: SortKeys = {}
): ServerRow[] => {
  const rank = (row: ServerRow): number => {
    return keys.rank?.get(row.id) ?? problemRank(row)
  }
  const players = (row: ServerRow): number => {
    return keys.players?.get(row.id) ?? row.info?.players ?? -1
  }
  // whatever the sort, online servers come first and the rest go by name
  return [...rows].sort((a, b) => {
    const apart = STATE_GROUP[a.state] - STATE_GROUP[b.state]
    if (apart !== 0) return apart
    if (a.state !== 'online') return byName(a, b)
    if (sort === 'players') return players(b) - players(a) || byName(a, b)
    if (sort === 'health') return rank(a) - rank(b) || byName(a, b)
    return byName(a, b)
  })
}

export const playersOnline = (rows: ServerRow[]): number => {
  return rows.reduce((sum, row) => {
    return sum + (row.info?.players ?? 0)
  }, 0)
}
