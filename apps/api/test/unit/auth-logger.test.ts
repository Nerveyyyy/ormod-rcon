import { Writable } from 'node:stream'
import { createAuth } from '@ormod/auth'
import pino from 'pino'
import { describe, expect, it, vi } from 'vitest'
import { serializeError } from '../../src/lib/logger.js'
import { authLogger } from '../../src/plugins/app/auth.js'

vi.unmock('@ormod/auth')

describe('better-auth logger', () => {
  it('writes better-auth logs as pino json, with errors cleaned', async () => {
    const lines: string[] = []
    const stream = new Writable({
      write(chunk, _encoding, done) {
        lines.push(String(chunk))
        done()
      },
    })
    const log = pino({ serializers: { err: serializeError } }, stream)
    const consoleSpy = [
      vi.spyOn(console, 'error'),
      vi.spyOn(console, 'warn'),
      vi.spyOn(console, 'log'),
    ]

    const auth = createAuth({
      db: {} as never,
      redisClient: {} as never,
      secret: 'x'.repeat(32),
      baseURL: 'http://localhost',
      trustedOrigins: [],
      logger: authLogger(log),
    })
    const ctx = await auth.$context
    ctx.logger.error(
      'sign-in failed',
      new Error('insert failed\nparams: secret-value')
    )

    const entry = JSON.parse(lines.at(-1) ?? '{}')
    expect(entry.level).toBe(50)
    expect(entry.msg).toBe('sign-in failed')
    expect(entry.err.message).toBe('insert failed')
    expect(JSON.stringify(entry)).not.toContain('secret-value')

    ctx.logger.error('Failed query: select 1\nparams: table@example.com')
    const raw = JSON.parse(lines.at(-1) ?? '{}')
    expect(raw.msg).toBe('Failed query: select 1')
    expect(JSON.stringify(raw)).not.toContain('table@example.com')
    for (const spy of consoleSpy) {
      expect(spy).not.toHaveBeenCalled()
    }
    vi.restoreAllMocks()
  })
})
