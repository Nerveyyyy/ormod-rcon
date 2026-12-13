import { describe, expect, it } from 'vitest'
import { accessFor } from '@/features/auth/permissions'

type Role = 'viewer' | 'moderator' | 'manager'

const servers = (role: Role | null): { id: string; role: Role }[] => {
  // a member sees only servers with a role, owners and admins get manager
  return role ? [{ id: 's1', role }] : []
}

const actions = (community: string, role: Role | null) => {
  const access = accessFor(community, servers(role))
  return {
    read: access.can('s1', { server: ['read'] }),
    operate: access.can('s1', { server: ['operate'] }),
    ban: access.can('s1', { ban: ['create'] }),
    manage: access.can('s1', { server: ['manage'] }),
    admins: access.can('s1', { server: ['permissions'] }),
    shutdown: access.can('s1', { server: ['shutdown'] }),
  }
}

describe('accessFor', () => {
  it('lets an owner do everything on a server', () => {
    expect(actions('owner', 'manager')).toEqual({
      read: true,
      operate: true,
      ban: true,
      manage: true,
      admins: true,
      shutdown: true,
    })
  })

  it('lets an admin do all but shut down', () => {
    expect(actions('admin', 'manager')).toEqual({
      read: true,
      operate: true,
      ban: true,
      manage: true,
      admins: true,
      shutdown: false,
    })
  })

  it.each([
    ['viewer', { read: true, operate: false, ban: false, manage: false }],
    ['moderator', { read: true, operate: true, ban: true, manage: false }],
    ['manager', { read: true, operate: true, ban: true, manage: true }],
  ] as const)('gives a member %s what the role allows', (role, expected) => {
    expect(actions('member', role)).toEqual({
      ...expected,
      admins: false,
      shutdown: false,
    })
  })

  it('denies a member without a role on the server', () => {
    expect(Object.values(actions('member', null))).not.toContain(true)
    const access = accessFor('member', [{ id: 's2', role: 'manager' }])
    expect(access.can('s1', { server: ['read'] })).toBe(false)
    expect(access.can(undefined, { server: ['read'] })).toBe(false)
  })

  it('denies everything until the role loads', () => {
    const access = accessFor(undefined, servers('manager'))
    expect(access.can('s1', { server: ['read'] })).toBe(false)
    expect(access.canAny({ server: ['read'] })).toBe(false)
  })

  it('keeps an admin manager on servers still loading', () => {
    expect(accessFor('admin', undefined).can('s1', { ban: ['lift'] })).toBe(
      true
    )
  })
})

describe('accessFor across servers', () => {
  const member = accessFor('member', [
    { id: 'a', role: 'moderator' },
    { id: 'b', role: 'viewer' },
    { id: 'c', role: 'manager' },
  ])

  it('needs the permission on every covered server', () => {
    expect(member.canEvery(['a', 'c'], { ban: ['create'] })).toBe(true)
    expect(member.canEvery(['a', 'b'], { ban: ['create'] })).toBe(false)
    // a server the member cannot see
    expect(member.canEvery(['a', 'x'], { ban: ['create'] })).toBe(false)
  })

  it('leaves every server, the empty list, to the community role', () => {
    expect(member.canEvery([], { ban: ['create'] })).toBe(false)
    expect(member.canAll({ ban: ['create'] })).toBe(false)
    const admin = accessFor('admin', [])
    expect(admin.canEvery([], { ban: ['create'] })).toBe(true)
    expect(admin.canAll({ ban: ['create'] })).toBe(true)
  })

  it('narrows a server picker to servers that allow it', () => {
    expect(
      member.serversWhere({ ban: ['create'] }).map((row) => {
        return row.id
      })
    ).toEqual(['a', 'c'])
    expect(member.canAny({ server: ['manage'] })).toBe(true)
    expect(accessFor('member', []).canAny({ player: ['note'] })).toBe(false)
  })
})
