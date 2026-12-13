import { describe, expect, it } from 'vitest'
import { ACTION_GROUPS, auditActionLabel } from '@/features/audit/actions'
import { actorNote } from '@/features/audit/audit-table'
import { detailItems } from '@/features/audit/details'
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
  const servers = [{ id: 's1', name: 'Alpha' }]

  it('hides empty values and keeps unknown keys', () => {
    const items = detailItems({ a: 'x', b: null, c: '', d: [], e: 2 })
    expect(
      items.map((item) => {
        return item.key
      })
    ).toEqual(['a', 'e'])
    expect(detailItems(null)).toEqual([])
  })

  it('formats known keys', () => {
    const items = detailItems(
      { serverIds: ['s1', 'zz'], everyMs: 3_600_000, time: 630, on: true },
      servers
    )
    expect(
      items.map((item) => {
        return item.value
      })
    ).toEqual(['Alpha, zz', '1h 0m', '06:30', 'Yes'])
  })

  it('reads an empty serverIds as every server', () => {
    expect(detailItems({ serverIds: [] })[0]?.value).toBe('All servers')
  })
})
