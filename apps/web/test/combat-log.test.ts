import { describe, expect, it } from 'vitest'
import {
  damageOf,
  filterHits,
  groupFights,
  hitResult,
  mergeCombatLogs,
  parseHit,
} from '@/features/players/combat-log'

// what the game does to each name before it joins the line
const pad = (name: string): string => {
  if (name.length > 16) return `${name.slice(0, 16)}..\t`
  return name.length < 8 ? `${name}\t\t` : `${name}\t`
}

const line = (
  age: number,
  attacker: string,
  weapon: string,
  target: string,
  part: string,
  before: number,
  after: number
): string => {
  return `${age}s\t${pad(attacker)}${pad(weapon)}${pad(target)}${pad(part)}12.5\t\t0.998\t\t${before}\t\t${after}`
}

const NOW = Date.UTC(2026, 11, 15, 17, 0, 0)
const iso = (ms: number): string => {
  return new Date(ms).toISOString()
}

describe('parseHit', () => {
  it('reads every column of a padded line', () => {
    expect(
      parseHit(
        line(12.5, 'Crozy', '7.62x54_low', 'SNIPERNALDO', 'Thorax', 100, 45.3),
        NOW
      )
    ).toEqual({
      at: NOW - 12_500,
      attacker: 'Crozy',
      weapon: '7.62x54_low',
      target: 'SNIPERNALDO',
      part: 'Thorax',
      distance: 12.5,
      penetration: 0.998,
      before: 100,
      after: 45.3,
    })
  })

  it('keeps the columns straight around empty and cut names', () => {
    expect(
      parseHit(
        line(1, '', 'explosive', 'skuttler_disarmed_low', 'plate', 5, -3),
        NOW
      )
    ).toMatchObject({
      attacker: '',
      weapon: 'explosive',
      target: 'skuttler_disarme..',
      part: 'plate',
    })
    expect(
      parseHit(line(1, 'exactly8', 'fists', 'a b', 'main', 5, 3), NOW)
    ).toMatchObject({ attacker: 'exactly8', weapon: 'fists', target: 'a b' })
  })

  it('refuses a line in another format', () => {
    expect(parseHit('awaiting event in last 10 seconds', NOW)).toBeNull()
    expect(parseHit('1s\tCrozy', NOW)).toBeNull()
  })
})

describe('mergeCombatLogs', () => {
  it('adds only what an older snapshot saw before a restart', () => {
    const { hits, unknown } = mergeCombatLogs([
      {
        takenAt: iso(NOW),
        data: {
          lines: [
            line(120, 'Crozy', 'fists', 'Rook', 'Thorax', 100, 90),
            line(10, 'Crozy', 'fists', 'Rook', 'Thorax', 90, 80),
            'something new',
          ],
        },
      },
      {
        // the same boot, read a little late
        takenAt: iso(NOW - 60_000),
        data: {
          lines: [line(59.6, 'Crozy', 'fists', 'Rook', 'Thorax', 100, 90)],
        },
      },
      {
        takenAt: iso(NOW - 3_600_000),
        data: {
          lines: [line(5, 'Rook', 'mp5_low', 'Crozy', 'Head', 50, 0)],
        },
      },
    ])
    expect(
      hits.map((hit) => {
        return hit.at
      })
    ).toEqual([NOW - 10_000, NOW - 120_000, NOW - 3_605_000])
    expect(unknown).toEqual(['something new'])
  })

  it('keeps the history when the newest log is empty', () => {
    const { hits } = mergeCombatLogs([
      { takenAt: iso(NOW), data: { lines: [] } },
      {
        takenAt: iso(NOW - 1_000),
        data: { lines: [line(5, 'A', 'fists', 'B', 'Head', 9, 8)] },
      },
    ])
    expect(hits).toHaveLength(1)
  })
})

describe('hitResult and damageOf', () => {
  const hit = (part: string, before: number, after: number) => {
    const parsed = parseHit(
      line(1, 'Crozy', 'fists', 'Rook', part, before, after),
      NOW
    )
    if (!parsed) throw new Error('no hit')
    return [hitResult(parsed), damageOf(parsed)]
  }

  it('tells a kill, a broken robot part and hits that did nothing apart', () => {
    expect(hit('Thorax', 100, 80)).toEqual(['hit', 20])
    expect(hit('Thorax', 10, -15)).toEqual(['kill', 10])
    expect(hit('plate', 10, -15)).toEqual(['broken', 10])
    expect(hit('plate', 0, -30)).toEqual(['already_down', 0])
    expect(hit('Thorax', -1, -1)).toEqual(['unconfirmed', 0])
  })
})

describe('filterHits and groupFights', () => {
  const { hits } = mergeCombatLogs([
    {
      takenAt: iso(NOW),
      data: {
        lines: [
          line(400, 'hunter_low', 'hunter_claw', 'Crozy', 'Thorax', 100, 80),
          line(395, 'Crozy', 'hatchet_low', 'hunter_low', 'plate', 20, -5),
          line(20, 'SNIPERNALDO', '5.45x39_low', 'Crozy', 'Head', 80, 30),
          line(10, 'SNIPERNALDO', '5.45x39_low', 'Crozy', 'Head', 30, -4),
        ],
      },
    },
  ])

  it('filters by who was on the other end', () => {
    const count = (filter: 'all' | 'players' | 'dealt' | 'taken') => {
      return filterHits(hits, filter, ['Crozy']).length
    }
    expect([
      count('all'),
      count('players'),
      count('dealt'),
      count('taken'),
    ]).toEqual([4, 2, 1, 3])
  })

  it('splits fights on a gap and sums each one', () => {
    const fights = groupFights(hits, ['Crozy'])
    expect(fights).toHaveLength(2)
    expect(fights[0]).toMatchObject({
      opponents: [{ name: 'SNIPERNALDO', person: true }],
      taken: 80,
      dealt: 0,
      died: true,
    })
    expect(fights[1]).toMatchObject({
      opponents: [{ name: 'hunter_low', person: false }],
      taken: 20,
      dealt: 20,
      kills: 0,
      died: false,
    })
  })
})
