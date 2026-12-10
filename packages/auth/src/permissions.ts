import {
  createAccessControl,
  type Role,
  type RoleAuthorizeRequest,
} from 'better-auth/plugins/access'
import {
  adminAc,
  defaultStatements,
  memberAc,
  ownerAc,
} from 'better-auth/plugins/organization/access'

const statement = {
  ...defaultStatements,
  server: ['create', 'read', 'update', 'delete'],
} as const

export type Permissions = RoleAuthorizeRequest<typeof statement>

export const ac = createAccessControl(statement)

export const roles = {
  owner: ac.newRole({
    ...ownerAc.statements,
    server: ['create', 'read', 'update', 'delete'],
  }),
  // renaming the community is the owner's call
  admin: ac.newRole({
    ...adminAc.statements,
    organization: [],
    server: ['read', 'update'],
  }),
  member: ac.newRole({
    ...memberAc.statements,
    server: ['read'],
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
