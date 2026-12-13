import { describe, expect, it } from 'vitest'
import type { ServerGrant } from '../src/permissions.js'
import {
  can,
  canOnServer,
  roleOn,
  roles,
  serversWhere,
} from '../src/permissions.js'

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

  it('lets only the owner change the community settings', () => {
    expect(can('owner', { community: ['update'] })).toBe(true)
    expect(can('admin', { community: ['update'] })).toBe(false)
    expect(can('member', { community: ['read'] })).toBe(true)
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
      'permissions',
    ] as const
    const allowed = (role: string) => {
      return actions.filter((action) => {
        return can(role, { server: [action] })
      })
    }
    const admin = ['read', 'update', 'operate', 'manage', 'permissions']
    expect(allowed('owner')).toEqual([...actions])
    expect(allowed('admin')).toEqual(admin)
    expect(allowed('member')).toEqual([])
    expect(allowed('admin,member')).toEqual(admin)
  })

  it('leaves server work to server roles for members', () => {
    expect(can('admin', { ban: ['lift'], webhook: ['delete'] })).toBe(true)
    expect(can('admin', { schedule: ['create'], player: ['moderate'] })).toBe(
      true
    )
    expect(can('member', { ban: ['read'] })).toBe(false)
    expect(can('member', { schedule: ['read'] })).toBe(false)
    expect(can('member', { player: ['read'] })).toBe(false)
    expect(can('owner', { webhook: ['create'], ban: ['create'] })).toBe(true)
  })
})

describe('server grants', () => {
  const grants: ServerGrant[] = [
    { serverId: 'a', role: 'manager' },
    { serverId: null, role: 'viewer' },
  ]

  it('judges a server by the highest grant that reaches it', () => {
    expect(canOnServer(grants, { server: ['manage'] }, 'a')).toBe(true)
    expect(canOnServer(grants, { server: ['manage'] }, 'b')).toBe(false)
    expect(canOnServer(grants, { server: ['read'] }, 'b')).toBe(true)
    expect(roleOn(grants, 'a')).toBe('manager')
    expect(roleOn(grants, 'b')).toBe('viewer')
    expect(roleOn([], 'a')).toBeNull()
  })

  it('judges no server by any grant', () => {
    expect(canOnServer(grants, { ban: ['create'] })).toBe(true)
    expect(canOnServer([], { server: ['read'] })).toBe(false)
  })

  it('lists the servers a permission reaches, null for every server', () => {
    expect(serversWhere(grants, { server: ['operate'] })).toEqual(['a'])
    expect(serversWhere(grants, { server: ['read'] })).toBeNull()
    expect(serversWhere([], { server: ['read'] })).toEqual([])
  })

  it('gives moderators bans and managers settings', () => {
    const on = (role: ServerGrant['role']): ServerGrant[] => {
      return [{ serverId: 'a', role }]
    }
    expect(canOnServer(on('viewer'), { ban: ['create'] }, 'a')).toBe(false)
    expect(canOnServer(on('moderator'), { ban: ['create'] }, 'a')).toBe(true)
    expect(canOnServer(on('moderator'), { server: ['manage'] }, 'a')).toBe(
      false
    )
    expect(canOnServer(on('manager'), { server: ['shutdown'] }, 'a')).toBe(
      false
    )
    expect(canOnServer(on('manager'), { server: ['permissions'] }, 'a')).toBe(
      false
    )
  })
})
