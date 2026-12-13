import { describe, expect, it } from 'vitest'
import { ACTION_GROUPS, auditActionLabel } from '@/features/audit/actions'
import { actorNote, detailItems } from '@/features/audit/audit-table'
import type { AuditRow } from '@/features/audit/queries'

describe('auditActionLabel', () => {
  it('names every known action in plain words', () => {
    for (const group of ACTION_GROUPS) {
      for (const action of group.actions) {
        expect(auditActionLabel(action)).not.toBe(action)
      }
    }
    expect(auditActionLabel('player.kick')).toBe('Kicked')
    expect(auditActionLabel('ban.create')).toBe('Banned')
    expect(auditActionLabel('server.update_settings')).toBe('Changed settings')
  })

  it('shows an unknown action as written', () => {
    expect(auditActionLabel('thing.happen')).toBe('thing.happen')
  })
})

describe('actorNote', () => {
  const row = (patch: Partial<AuditRow>): AuditRow => {
    return {
      actorType: 'user',
      channel: 'web',
      ...patch,
    } as AuditRow
  }

  it('marks MCP and schedule actors', () => {
    expect(actorNote(row({}))).toBeNull()
    expect(actorNote(row({ actorType: 'mcp', channel: 'mcp' }))).toBe('via MCP')
    expect(actorNote(row({ actorType: 'schedule', channel: null }))).toBe(
      'schedule'
    )
  })
})

describe('detailItems', () => {
  it('lists the keys and writes objects as JSON', () => {
    expect(detailItems({ a: 'x', b: 2, c: { d: 1 } })).toEqual([
      { label: 'a', value: 'x' },
      { label: 'b', value: '2' },
      { label: 'c', value: '{"d":1}' },
    ])
    expect(detailItems(null)).toEqual([])
  })
})
