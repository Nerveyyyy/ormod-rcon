import { describe, expect, it } from 'vitest'
import { parseCombatLine } from '#rcon/combat-log.js'

// CheckLength from the game
function pad(name: string): string {
  if (name.length > 16) return `${name.slice(0, 16)}..\t`
  return name.length < 8 ? `${name}\t\t` : `${name}\t`
}

function line(
  age: string,
  shooter: string,
  bullet: string,
  target: string,
  location: string,
  tail = '12.5\t\t0.998\t\t100\t\t45.3'
): string {
  return `${age}s\t${pad(shooter)}${pad(bullet)}${pad(target)}${pad(location)}${tail}`
}

describe('parseCombatLine', () => {
  it('reads every column of a padded line', () => {
    expect(
      parseCombatLine(
        line('12.5', 'Crozy', '7.62x54_low', 'SNIPERNALDO', 'Thorax')
      )
    ).toEqual({
      ageSeconds: 12.5,
      shooter: 'Crozy',
      shooterTruncated: false,
      bulletType: '7.62x54_low',
      target: 'SNIPERNALDO',
      targetTruncated: false,
      hitLocation: 'Thorax',
      distance: 12.5,
      penetration: 0.998,
      oldHP: 100,
      newHP: 45.3,
    })
  })

  it('keeps columns straight around empty and cut names', () => {
    expect(
      parseCombatLine(
        line(
          '1',
          '',
          'explosive',
          'skuttler_disarmed_low',
          'plate',
          '3\t\t0\t\t5\t\t-3'
        )
      )
    ).toMatchObject({
      shooter: '',
      shooterTruncated: false,
      bulletType: 'explosive',
      target: 'skuttler_disarme',
      targetTruncated: true,
      hitLocation: 'plate',
      oldHP: 5,
      newHP: -3,
    })
    expect(
      parseCombatLine(line('1', 'exactly8', 'fists', 'a b', 'main'))
    ).toMatchObject({
      shooter: 'exactly8',
      bulletType: 'fists',
      target: 'a b',
      hitLocation: 'main',
    })
  })

  it('cuts a long shooter and bullet type to 16 characters', () => {
    expect(
      parseCombatLine(
        line(
          '2',
          'a_very_long_player_alias',
          'bullet_that_is_far_too_long',
          'Rook',
          'Head'
        )
      )
    ).toMatchObject({
      shooter: 'a_very_long_play',
      shooterTruncated: true,
      bulletType: 'bullet_that_is_f',
      target: 'Rook',
    })
  })

  it('treats a 16 character name as complete', () => {
    expect(
      parseCombatLine(line('2', '0123456789abcdef', 'fists', 'Rook', 'Head'))
    ).toMatchObject({ shooter: '0123456789abcdef', shooterTruncated: false })
  })

  it('reads a robot shooter hitting a plate', () => {
    expect(
      parseCombatLine(line('4', 'hunter_low', 'hunter_claw', 'Crozy', 'plate'))
    ).toMatchObject({
      shooter: 'hunter_low',
      bulletType: 'hunter_claw',
      target: 'Crozy',
      hitLocation: 'plate',
    })
    expect(
      parseCombatLine(line('4', 'Crozy', 'hatchet_low', 'hunter_low', 'plate'))
    ).toMatchObject({ target: 'hunter_low', hitLocation: 'plate' })
  })

  it('reads a building target hit on main', () => {
    expect(
      parseCombatLine(line('4', 'Crozy', 'explosive', 'wall_wood', 'main'))
    ).toMatchObject({ target: 'wall_wood', hitLocation: 'main' })
  })

  it('reads an unconfirmed hit as -1 health', () => {
    expect(
      parseCombatLine(
        line('0', 'Crozy', 'fists', 'Rook', 'Head', '1.5\t\t1\t\t-1\t\t-1')
      )
    ).toMatchObject({ ageSeconds: 0, oldHP: -1, newHP: -1 })
  })

  it('reads exponent and comma decimals', () => {
    expect(
      parseCombatLine(
        line(
          '1234,5',
          'Crozy',
          'fists',
          'Rook',
          'Head',
          '0,01\t\t1E-05\t\t90\t\t80'
        )
      )
    ).toMatchObject({
      ageSeconds: 1234.5,
      distance: 0.01,
      penetration: 0.00001,
      oldHP: 90,
      newHP: 80,
    })
  })

  it('reads a projectile invalid line', () => {
    expect(
      parseCombatLine(
        line(
          '7.1',
          'Crozy',
          '5.45x39_low',
          'Rook',
          'Head',
          '20.5\t\tprojectile invalid'
        )
      )
    ).toMatchObject({
      shooter: 'Crozy',
      target: 'Rook',
      distance: 20.5,
      oldHP: -1,
      newHP: -1,
    })
  })

  it('returns null for the waiting message and garbage', () => {
    expect(parseCombatLine('awaiting event in last 10 seconds')).toBeNull()
    expect(parseCombatLine('')).toBeNull()
    expect(parseCombatLine('1s\tCrozy')).toBeNull()
    expect(parseCombatLine('not a hit')).toBeNull()
    expect(
      parseCombatLine(
        line('1', 'Crozy', 'fists', 'Rook', 'Head', 'x\t\ty\t\t1\t\t2')
      )
    ).toBeNull()
  })
})
