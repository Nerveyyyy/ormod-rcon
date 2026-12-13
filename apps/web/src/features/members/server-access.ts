import type { ServerRoleGrant } from '@ormod/api/schemas/members/_memberId/server-roles'
import type { ServerRole } from '@ormod/api/schemas/servers'
import { hasRole, SERVER_ROLES } from '@ormod/auth/permissions'
import { m } from '@/paraglide/messages.js'

export type AccessMode = 'none' | 'all' | 'servers'

// what the server access editor holds
export interface AccessValue {
  mode: AccessMode
  // the role on every server, current and future
  allRole: ServerRole
  // a role per chosen server, only servers that have one
  roles: Record<string, ServerRole>
}

export const NO_ACCESS: AccessValue = {
  mode: 'none',
  allRole: 'viewer',
  roles: {},
}

export const SERVER_ROLE_LABELS: Record<ServerRole, () => string> = {
  viewer: m.members_server_role_viewer,
  moderator: m.members_server_role_moderator,
  manager: m.members_server_role_manager,
}

export const COMMUNITY_ROLE_LABELS: Record<string, () => string> = {
  owner: m.members_role_owner,
  admin: m.members_role_admin,
  member: m.members_role_member,
}

export const toServerRole = (value: string): ServerRole | undefined => {
  return SERVER_ROLES.find((role) => {
    return role === value
  })
}

// An every-server grant wins the mode. Per-server grants next to it can only
// come from the api, and saving the editor drops them.
export const fromGrants = (grants: readonly ServerRoleGrant[]): AccessValue => {
  const every = grants.find((grant) => {
    return grant.serverId === null
  })
  const roles: Record<string, ServerRole> = {}
  for (const grant of grants) {
    if (grant.serverId !== null) roles[grant.serverId] = grant.role
  }
  let mode: AccessMode = 'none'
  if (every) mode = 'all'
  else if (Object.keys(roles).length > 0) mode = 'servers'
  return { mode, allRole: every?.role ?? 'viewer', roles }
}

// servers that no longer exist fall out, the api would refuse them
export const toGrants = (
  value: AccessValue,
  serverIds: readonly string[]
): ServerRoleGrant[] => {
  if (value.mode === 'all') return [{ serverId: null, role: value.allRole }]
  if (value.mode === 'none') return []
  return serverIds.flatMap((serverId) => {
    const role = value.roles[serverId]
    return role ? [{ serverId, role }] : []
  })
}

// grants the editor cannot show, which saving it replaces
export const hiddenGrants = (grants: readonly ServerRoleGrant[]): number => {
  const every = grants.some((grant) => {
    return grant.serverId === null
  })
  return every ? grants.length - 1 : 0
}

interface ServerName {
  id: string
  name: string
}

export interface Summary {
  text: string
  // the servers and roles behind a count
  title?: string
}

export const accessSummary = (
  communityRole: string,
  grants: readonly ServerRoleGrant[],
  servers: readonly ServerName[]
): Summary => {
  if (!hasRole(communityRole, 'member')) {
    return {
      text: m.members_access_all_role({
        role: m.members_server_role_manager(),
      }),
    }
  }
  const every = grants.find((grant) => {
    return grant.serverId === null
  })
  if (every) {
    return {
      text: m.members_access_all_role({
        role: SERVER_ROLE_LABELS[every.role](),
      }),
    }
  }
  if (grants.length === 0) return { text: m.members_access_none() }
  const named = grants.map((grant) => {
    const name =
      servers.find((server) => {
        return server.id === grant.serverId
      })?.name ?? grant.serverId
    return { name, role: SERVER_ROLE_LABELS[grant.role]() }
  })
  const title = named
    .map((item) => {
      return `${item.name} · ${item.role}`
    })
    .join('\n')
  const roles = new Set(
    named.map((item) => {
      return item.role
    })
  )
  const [first] = named
  if (named.length === 1 && first) return { text: title }
  const count = m.members_access_servers({ count: named.length })
  return {
    text: roles.size === 1 && first ? `${count} · ${first.role}` : count,
    title,
  }
}
