import type { CommunityAdmin } from '@ormod/api/schemas/community/admins'
import { isSteamId } from '@/lib/steam-id'
import { m } from '@/paraglide/messages.js'

// pasted text split on whitespace and commas, each Steam ID once
export const parseSteamIds = (
  text: string
): { ids: string[]; invalid: string[] } => {
  const parts = [
    ...new Set(
      text.split(/[\s,]+/).filter((part) => {
        return part !== ''
      })
    ),
  ]
  return {
    ids: parts.filter(isSteamId),
    invalid: parts.filter((part) => {
      return !isSteamId(part)
    }),
  }
}

// Counts the connected servers that hold the saved level. A person who is not
// saved counts wherever they are listed.
export const serversSummary = (
  admin: CommunityAdmin,
  connectedIds: string[]
): { text: string; missing: string[] } => {
  const held = new Set(
    admin.servers
      .filter((entry) => {
        return (
          admin.permission === null || entry.permission === admin.permission
        )
      })
      .map((entry) => {
        return entry.serverId
      })
  )
  const missing = connectedIds.filter((id) => {
    return !held.has(id)
  })
  const total = connectedIds.length
  if (total === 0) return { text: m.game_admins_servers_none(), missing }
  if (missing.length === 0) {
    return { text: m.game_admins_servers_all({ total }), missing }
  }
  return {
    text: m.game_admins_servers_some({ count: total - missing.length, total }),
    missing,
  }
}
