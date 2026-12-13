import type { Role, RoleAuthorizeRequest } from 'better-auth/plugins/access'
import { createAccessControl } from 'better-auth/plugins/access'
import {
  adminAc,
  defaultStatements,
  memberAc,
  ownerAc,
} from 'better-auth/plugins/organization/access'

const statement = {
  ...defaultStatements,
  server: [
    'create',
    'read',
    'update',
    'delete',
    'operate',
    'manage',
    'shutdown',
  ],
  ban: ['read', 'create', 'lift'],
  webhook: ['read', 'create', 'update', 'delete'],
  schedule: ['read', 'create', 'update', 'delete'],
  orgSettings: ['read', 'update'],
  player: ['read', 'note'],
} as const

export type Permissions = RoleAuthorizeRequest<typeof statement>

export const ac = createAccessControl(statement)

export const roles = {
  owner: ac.newRole({
    ...ownerAc.statements,
    server: [
      'create',
      'read',
      'update',
      'delete',
      'operate',
      'manage',
      'shutdown',
    ],
    ban: ['read', 'create', 'lift'],
    webhook: ['read', 'create', 'update', 'delete'],
    schedule: ['read', 'create', 'update', 'delete'],
    orgSettings: ['read', 'update'],
    player: ['read', 'note'],
  }),
  // renaming the community is the owner's call
  admin: ac.newRole({
    ...adminAc.statements,
    organization: [],
    server: ['read', 'update', 'operate', 'manage'],
    ban: ['read', 'create', 'lift'],
    webhook: ['read', 'create', 'update', 'delete'],
    schedule: ['read', 'create', 'update', 'delete'],
    orgSettings: ['read', 'update'],
    player: ['read', 'note'],
  }),
  member: ac.newRole({
    ...memberAc.statements,
    server: ['read'],
    ban: ['read'],
    schedule: ['read'],
    orgSettings: ['read'],
    player: ['read', 'note'],
  }),
} satisfies Record<string, Role>

export const hasRole = (roleField: string, name: string): boolean => {
  return roleField.split(',').includes(name)
}

// allowed when any role the member holds grants the permission
export const can = (roleField: string, permissions: Permissions): boolean => {
  return Object.entries(roles).some(([name, role]) => {
    return hasRole(roleField, name) && role?.authorize(permissions).success
  })
}
