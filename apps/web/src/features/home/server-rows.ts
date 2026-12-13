import type { Server } from '@ormod/api/schemas/servers'
import { frameHealth } from '@/features/servers/frame-health'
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
  return servers.map((server) => {
    const info = live[server.id]?.info ?? null
    return {
      id: server.id,
      name: server.name,
      state: server.status.state,
      info: server.status.state === 'online' ? info : null,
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

export const sortRows = (rows: ServerRow[], sort: ServerSort): ServerRow[] => {
  return [...rows].sort((a, b) => {
    if (sort === 'players') {
      return (b.info?.players ?? -1) - (a.info?.players ?? -1) || byName(a, b)
    }
    if (sort === 'health')
      return problemRank(a) - problemRank(b) || byName(a, b)
    return byName(a, b)
  })
}

export const playersOnline = (rows: ServerRow[]): number => {
  return rows.reduce((sum, row) => {
    return sum + (row.info?.players ?? 0)
  }, 0)
}
