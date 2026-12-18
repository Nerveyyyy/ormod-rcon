import { describe, expect, it } from 'vitest'
import type { Hit } from '@/features/players/combat-log'
import {
  damageOf,
  filterHits,
  groupFights,
  hitResult,
} from '@/features/players/combat-log'

const ME = '76561198000000001'
const FOE = '76561198000000002'
const NOW = Date.UTC(2026, 11, 15, 17, 0, 0)

interface Spec {
  ago: number
  shooter?: [string, string | null]
  target?: [string, string | null]
  part?: string
  oldHp: number
  newHp: number
}

let nextId = 0
const hit = ({
  ago,
  shooter = ['Crozy', ME],
  target = ['Rook', FOE],
  part = 'Thorax',
  oldHp,
  newHp,
}: Spec): Hit => {
  nextId += 1
  return {
    id: String(nextId),
    serverId: 's1',
    occurredAt: new Date(NOW - ago * 1000).toISOString(),
    eventId: null,
    bulletId: null,
    shooterSteamId: shooter[1],
    shooter: shooter[0],
    weapon: 'fists',
    shooterX: null,
    shooterY: null,
    shooterZ: null,
    shooterLookX: null,
    shooterLookY: null,
    shooterLookZ: null,
    targetSteamId: target[1],
    target: target[0],
    targetX: null,
    targetY: null,
    targetZ: null,
    hitLocation: part,
    bulletType: null,
    distance: 12.5,
    penetration: 0.998,
    oldHp,
    newHp,
    inferred: false,
  }
}

describe('hitResult and damageOf', () => {
  const read = (spec: Spec) => {
    const row = hit(spec)
    return [hitResult(row), damageOf(row)]
  }

  it('tells a kill, a broken robot part and hits that did nothing apart', () => {
    expect(read({ ago: 1, oldHp: 100, newHp: 80 })).toEqual(['hit', 20])
    expect(read({ ago: 1, oldHp: 10, newHp: -15 })).toEqual(['kill', 10])
    expect(
      read({
        ago: 1,
        target: ['hunter_low', null],
        part: 'plate',
        oldHp: 10,
        newHp: -15,
      })
    ).toEqual(['broken', 10])
    expect(
      read({
        ago: 1,
        target: ['hunter_low', null],
        part: 'plate',
        oldHp: 0,
        newHp: -30,
      })
    ).toEqual(['already_down', 0])
    expect(read({ ago: 1, oldHp: -1, newHp: -1 })).toEqual(['unconfirmed', 0])
  })
})

describe('filterHits and groupFights', () => {
  const hunter: [string, string | null] = ['hunter_low', null]
  const hits = [
    hit({
      ago: 10,
      shooter: ['Rook', FOE],
      target: ['Crozy', ME],
      part: 'Head',
      oldHp: 30,
      newHp: -4,
    }),
    hit({
      ago: 20,
      shooter: ['Rook', FOE],
      target: ['Crozy', ME],
      part: 'Head',
      oldHp: 80,
      newHp: 30,
    }),
    hit({ ago: 395, target: hunter, part: 'plate', oldHp: 20, newHp: -5 }),
    hit({
      ago: 400,
      shooter: hunter,
      target: ['Crozy', ME],
      oldHp: 100,
      newHp: 80,
    }),
  ]

  it('filters by steam id', () => {
    const count = (filter: 'all' | 'players' | 'dealt' | 'taken') => {
      return filterHits(hits, filter, ME).length
    }
    expect([
      count('all'),
      count('players'),
      count('dealt'),
      count('taken'),
    ]).toEqual([4, 2, 1, 3])
  })

  it('splits fights on a gap and sums each one', () => {
    const fights = groupFights(hits, ME)
    expect(fights).toHaveLength(2)
    expect(fights[0]).toMatchObject({
      opponents: [{ name: 'Rook', steamId: FOE, person: true }],
      taken: 80,
      dealt: 0,
      died: true,
    })
    expect(fights[1]).toMatchObject({
      opponents: [{ name: 'hunter_low', steamId: null, person: false }],
      taken: 20,
      dealt: 20,
      kills: 0,
      died: false,
    })
  })
})
