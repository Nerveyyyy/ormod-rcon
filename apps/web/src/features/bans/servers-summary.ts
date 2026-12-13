import type { Ban } from '@ormod/api/schemas/bans'
import { m } from '@/paraglide/messages.js'

// "All servers", one name, "3 servers" or "4 of 6 servers active"
export const serversSummary = (
  ban: Pick<Ban, 'scope' | 'servers'>,
  serverName: (id: string) => string
): string => {
  const total = ban.servers.length
  const active = ban.servers.filter((server) => {
    return server.status === 'active'
  }).length
  const [only] = ban.servers
  if (total === 1 && only) return serverName(only.serverId)
  if (active > 0 && active < total) {
    return m.bans_servers_partly({ active, total })
  }
  if (ban.scope === 'all' && active === total) return m.scope_all_servers()
  return m.bans_servers_count({ count: total })
}
