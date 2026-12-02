import { describe, expect, it } from 'vitest'
import { assertResetAllowed } from '../src/seed/guard.js'

describe('seed reset guard', () => {
  it('allows local hosts', () => {
    for (const host of ['localhost', '127.0.0.1', 'postgres']) {
      expect(() =>
        assertResetAllowed(`postgres://u:p@${host}:5432/ormod`)
      ).not.toThrow()
    }
  })

  it('rejects remote hosts', () => {
    expect(() =>
      assertResetAllowed('postgres://u:p@db.example.com:5432/ormod')
    ).toThrow(/refusing/)
  })
})
