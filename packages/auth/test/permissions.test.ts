import { describe, expect, it } from 'vitest'
import { roles } from '../src/permissions.js'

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
})
