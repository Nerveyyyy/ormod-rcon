import { describe, expect, it } from 'vitest'
import { can, roles } from '../src/permissions.js'

describe('organization roles', () => {
  it('keeps better-auth default permissions for owner and admin', () => {
    expect(roles.owner?.authorize({ organization: ['delete'] }).success).toBe(
      true
    )
    expect(roles.admin?.authorize({ member: ['create'] }).success).toBe(true)
    expect(roles.member?.authorize({ member: ['create'] }).success).toBe(false)
  })

  it('lets only the owner rename the community', () => {
    expect(roles.owner?.authorize({ organization: ['update'] }).success).toBe(
      true
    )
    expect(roles.admin?.authorize({ organization: ['update'] }).success).toBe(
      false
    )
  })

  it('gives each role its server actions', () => {
    const allowed = (role: string) => {
      return ['create', 'read', 'update', 'delete'].filter((action) => {
        return can(role, { server: [action as 'read'] })
      })
    }
    expect(allowed('owner')).toEqual(['create', 'read', 'update', 'delete'])
    expect(allowed('admin')).toEqual(['read', 'update'])
    expect(allowed('member')).toEqual(['read'])
    expect(allowed('admin,member')).toEqual(['read', 'update'])
  })
})
