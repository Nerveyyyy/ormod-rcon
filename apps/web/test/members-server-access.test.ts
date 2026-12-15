import { describe, expect, it } from 'vitest'
import { memberActions } from '@/features/members/members-table'
import {
  accessSummary,
  fromGrants,
  hiddenGrants,
  NO_ACCESS,
  toGrants,
} from '@/features/members/server-access'

const IDS = ['a', 'b', 'c']
const SERVERS = [
  { id: 'a', name: 'Alpha' },
  { id: 'b', name: 'Bravo' },
  { id: 'c', name: 'Charlie' },
]

describe('server access value', () => {
  it('maps no access to no grants', () => {
    expect(toGrants(NO_ACCESS, IDS)).toEqual([])
    expect(fromGrants([])).toEqual(NO_ACCESS)
  })

  it('maps one role on every server to a null grant', () => {
    const value = fromGrants([{ serverId: null, role: 'moderator' }])
    expect(value.mode).toBe('all')
    expect(value.allRole).toBe('moderator')
    expect(toGrants(value, IDS)).toEqual([
      { serverId: null, role: 'moderator' },
    ])
  })

  it('maps per-server roles in server order and drops missing servers', () => {
    const grants = [
      { serverId: 'c', role: 'manager' as const },
      { serverId: 'a', role: 'viewer' as const },
      { serverId: 'gone', role: 'viewer' as const },
    ]
    const value = fromGrants(grants)
    expect(value.mode).toBe('servers')
    expect(toGrants(value, IDS)).toEqual([
      { serverId: 'a', role: 'viewer' },
      { serverId: 'c', role: 'manager' },
    ])
  })

  it('keeps the chosen roles when the mode flips but sends only the mode', () => {
    const value = fromGrants([{ serverId: 'a', role: 'viewer' }])
    expect(toGrants({ ...value, mode: 'none' }, IDS)).toEqual([])
    expect(toGrants({ ...value, mode: 'servers' }, IDS)).toEqual([
      { serverId: 'a', role: 'viewer' },
    ])
  })

  it('shows an every-server grant beside per-server ones as every server', () => {
    const grants = [
      { serverId: null, role: 'viewer' as const },
      { serverId: 'a', role: 'manager' as const },
    ]
    expect(fromGrants(grants).mode).toBe('all')
    expect(hiddenGrants(grants)).toBe(1)
    expect(toGrants(fromGrants(grants), IDS)).toEqual([
      { serverId: null, role: 'viewer' },
    ])
  })
})

describe('accessSummary', () => {
  it('gives owners and admins manager everywhere', () => {
    expect(accessSummary('admin', [], SERVERS).text).toBe(
      'All servers · Manager'
    )
  })

  it('summarises a member', () => {
    expect(accessSummary('member', [], SERVERS).text).toBe('No servers')
    expect(
      accessSummary('member', [{ serverId: 'b', role: 'moderator' }], SERVERS)
        .text
    ).toBe('Bravo · Moderator')
    expect(
      accessSummary(
        'member',
        [
          { serverId: 'a', role: 'viewer' },
          { serverId: 'b', role: 'viewer' },
        ],
        SERVERS
      ).text
    ).toBe('2 servers · Viewer')
    const mixed = accessSummary(
      'member',
      [
        { serverId: 'a', role: 'viewer' },
        { serverId: 'c', role: 'manager' },
      ],
      SERVERS
    )
    expect(mixed.text).toBe('2 servers')
    expect(mixed.title).toBe('Alpha · Viewer\nCharlie · Manager')
  })
})

describe('memberActions', () => {
  it('offers nothing on yourself or the owner', () => {
    expect(
      memberActions({ callerOwner: true, self: true, role: 'owner' })
    ).toEqual([])
    expect(
      memberActions({ callerOwner: false, self: false, role: 'owner' })
    ).toEqual([])
  })

  it('lets the owner change roles both ways', () => {
    expect(
      memberActions({ callerOwner: true, self: false, role: 'member' })
    ).toEqual(['access', 'make-admin', 'password', 'remove'])
    expect(
      memberActions({ callerOwner: true, self: false, role: 'admin' })
    ).toEqual(['make-member', 'password', 'remove'])
  })

  it('keeps admins away from other admins and roles', () => {
    expect(
      memberActions({ callerOwner: false, self: false, role: 'admin' })
    ).toEqual([])
    expect(
      memberActions({ callerOwner: false, self: false, role: 'member' })
    ).toEqual(['access', 'password', 'remove'])
  })
})
