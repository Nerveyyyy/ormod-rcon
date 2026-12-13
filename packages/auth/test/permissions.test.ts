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

  it('lets the owner and admin change the community settings', () => {
    expect(can('owner', { community: ['update'] })).toBe(true)
    expect(can('admin', { community: ['update'] })).toBe(true)
    expect(can('member', { community: ['update'] })).toBe(false)
  })

  it('gives each role its server actions', () => {
    const actions = [
      'create',
      'read',
      'update',
      'delete',
      'operate',
      'manage',
      'shutdown',
    ] as const
    const allowed = (role: string) => {
      return actions.filter((action) => {
        return can(role, { server: [action] })
      })
    }
    expect(allowed('owner')).toEqual([...actions])
    expect(allowed('admin')).toEqual(['read', 'update', 'operate', 'manage'])
    expect(allowed('member')).toEqual(['read'])
    expect(allowed('admin,member')).toEqual([
      'read',
      'update',
      'operate',
      'manage',
    ])
  })

  it('gives each role its moderation and config access', () => {
    expect(can('admin', { ban: ['lift'], webhook: ['delete'] })).toBe(true)
    expect(can('admin', { schedule: ['create'], player: ['note'] })).toBe(true)
    expect(can('admin', { player: ['moderate'] })).toBe(true)
    expect(can('member', { ban: ['read'], schedule: ['read'] })).toBe(true)
    expect(can('member', { player: ['note'] })).toBe(true)
    expect(can('member', { ban: ['create'] })).toBe(false)
    expect(can('member', { schedule: ['update'] })).toBe(false)
    expect(can('member', { player: ['moderate'] })).toBe(false)
    expect(can('member', { webhook: ['read'] })).toBe(false)
    expect(can('owner', { webhook: ['create'], ban: ['create'] })).toBe(true)
  })
})
