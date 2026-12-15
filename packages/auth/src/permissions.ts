import type { Role, RoleAuthorizeRequest } from 'better-auth/plugins/access'
import { createAccessControl } from 'better-auth/plugins/access'
import {
  adminAc,
  defaultStatements,
  memberAc,
  ownerAc,
} from 'better-auth/plugins/organization/access'

const APP_STATEMENT = {
  server: [
    'create',
    'read',
    'update',
    'delete',
    'operate',
    'manage',
    'shutdown',
    'permissions',
  ],
  ban: ['read', 'create', 'lift'],
  webhook: ['read', 'create', 'update', 'delete'],
  schedule: ['read', 'create', 'update', 'delete'],
  player: ['read', 'note', 'moderate'],
  community: ['read', 'update'],
} as const

const STATEMENT = { ...defaultStatements, ...APP_STATEMENT }

export type Permissions = RoleAuthorizeRequest<typeof STATEMENT>

export const ac = createAccessControl(STATEMENT)

// community roles, the better-auth member.role
export const roles = {
  owner: ac.newRole({
    ...ownerAc.statements,
    ...APP_STATEMENT,
  }),
  // renaming the community is the owner's call
  admin: ac.newRole({
    ...adminAc.statements,
    organization: [],
    server: ['read', 'update', 'operate', 'manage', 'permissions'],
    ban: ['read', 'create', 'lift'],
    webhook: ['read', 'create', 'update', 'delete'],
    schedule: ['read', 'create', 'update', 'delete'],
    player: ['read', 'note', 'moderate'],
    community: ['read'],
  }),
  member: ac.newRole({
    ...memberAc.statements,
    community: ['read'],
  }),
} satisfies Record<string, Role>

// Roles a member holds per server. Kept apart from roles, which better-auth
// takes as the community roles an invitation may carry.
export const serverRoles = {
  viewer: ac.newRole({
    server: ['read'],
    ban: ['read'],
    player: ['read', 'note'],
  }),
  moderator: ac.newRole({
    server: ['read', 'operate'],
    ban: ['read', 'create', 'lift'],
    player: ['read', 'note'],
  }),
  manager: ac.newRole({
    server: ['read', 'operate', 'manage'],
    ban: ['read', 'create', 'lift'],
    player: ['read', 'note'],
  }),
} satisfies Record<string, Role>

export type ServerRole = keyof typeof serverRoles

// lowest first
export const SERVER_ROLES = ['viewer', 'moderator', 'manager'] as const

export interface ServerGrant {
  // null is every server, current and future
  serverId: string | null
  role: ServerRole
}

export const hasRole = (roleField: string, name: string): boolean => {
  return roleField.split(',').includes(name)
}

// allowed when any role the member holds grants the permission
export const can = (roleField: string, permissions: Permissions): boolean => {
  return Object.entries(roles).some(([name, role]) => {
    return hasRole(roleField, name) && role?.authorize(permissions).success
  })
}

const reaches = (grant: ServerGrant, serverId: string): boolean => {
  return grant.serverId === null || grant.serverId === serverId
}

const allows = (grant: ServerGrant, permissions: Permissions): boolean => {
  return serverRoles[grant.role].authorize(permissions).success
}

// on that server, or on any server when none is named
export const canOnServer = (
  grants: ServerGrant[],
  permissions: Permissions,
  serverId?: string
): boolean => {
  return grants.some((grant) => {
    return (
      (serverId === undefined || reaches(grant, serverId)) &&
      allows(grant, permissions)
    )
  })
}

// the servers the grants allow it on; null means every server
export const serversWhere = (
  grants: ServerGrant[],
  permissions: Permissions
): string[] | null => {
  const allowed = grants.filter((grant) => {
    return allows(grant, permissions)
  })
  const ids: string[] = []
  for (const grant of allowed) {
    if (grant.serverId === null) return null
    ids.push(grant.serverId)
  }
  return ids
}

export interface SecondFactors {
  twoFactor: boolean
  passkey: boolean
}

// the one rule for what counts, here because the web reads this file too
export const hasSecondFactor = ({
  twoFactor,
  passkey,
}: SecondFactors): boolean => {
  return twoFactor || passkey
}

// the highest role that reaches the server
export const roleOn = (
  grants: ServerGrant[],
  serverId: string
): ServerRole | null => {
  const held = grants
    .filter((grant) => {
      return reaches(grant, serverId)
    })
    .map((grant) => {
      return SERVER_ROLES.indexOf(grant.role)
    })
  return held.length === 0 ? null : SERVER_ROLES[Math.max(...held)]!
}
