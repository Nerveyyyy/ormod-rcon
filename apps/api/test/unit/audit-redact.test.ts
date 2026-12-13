import { describe, expect, it } from 'vitest'
import { redact } from '../../src/lib/audit.js'

describe('redact', () => {
  it('replaces secret fields at any depth', () => {
    expect(
      redact({
        name: 'a',
        password: 'p',
        webhook: { URL: 'https://discord.example/x', list: [{ apiKey: 'k' }] },
        token: 't',
        key: 'k',
        secret: 's',
      })
    ).toEqual({
      name: 'a',
      password: '[redacted]',
      webhook: { URL: '[redacted]', list: [{ apiKey: '[redacted]' }] },
      token: '[redacted]',
      key: '[redacted]',
      secret: '[redacted]',
    })
  })

  it('replaces any key that contains password, whatever its case', () => {
    expect(
      redact({ ServerPassword: 'a', adminPassword2: 'b', passwordHint: 'c' })
    ).toEqual({
      ServerPassword: '[redacted]',
      adminPassword2: '[redacted]',
      passwordHint: '[redacted]',
    })
  })

  it('leaves plain values alone', () => {
    expect(redact('text')).toBe('text')
    expect(redact(null)).toBeNull()
    expect(redact([1, 2])).toEqual([1, 2])
  })
})
