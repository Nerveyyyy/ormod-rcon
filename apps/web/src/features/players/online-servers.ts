import type { Server } from '@ormod/api/schemas/servers'
import { m } from '@/paraglide/messages.js'

// one name, or a count with the names on hover; null when none is known
export const onlineServersLabel = (
  serverIds: string[],
  servers: Pick<Server, 'id' | 'name'>[]
): { text: string; title: string } | null => {
  const names = serverIds.flatMap((id) => {
    const name = servers.find((server) => {
      return server.id === id
    })?.name
    return name ? [name] : []
  })
  const [only] = names
  if (only === undefined) return null
  if (names.length === 1) return { text: only, title: only }
  return {
    text: m.players_servers_count({ count: names.length }),
    title: names.join('\n'),
  }
}
