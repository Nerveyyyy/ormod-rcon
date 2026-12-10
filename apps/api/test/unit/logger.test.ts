import { describe, expect, it } from 'vitest'
import { logUrl, serializeError } from '../../src/lib/logger.js'

describe('logUrl', () => {
  it('drops the query string and fragment', () => {
    expect(logUrl('/oauth/consent?client_id=a&sig=secret')).toBe(
      '/oauth/consent'
    )
    expect(logUrl('/api/me?x=1#frag')).toBe('/api/me')
  })

  it('leaves other urls alone', () => {
    expect(logUrl('/api/health')).toBe('/api/health')
    expect(logUrl('/users')).toBe('/users')
  })
})

describe('serializeError', () => {
  const failedQuery = () => {
    const cause = Object.assign(new Error('duplicate key value'), {
      parameters: ['cause-secret'],
      args: ['cause-secret'],
    })
    return Object.assign(
      new Error('Failed query: insert into "user" values ($1)\nparams: a@b.c', {
        cause,
      }),
      { query: 'insert into "user" values ($1)', params: ['a@b.c'] }
    )
  }

  it('cuts the bound values out of the message and props', () => {
    const out = JSON.stringify(serializeError(failedQuery()))
    expect(out).toContain('Failed query: insert into')
    expect(out).toContain('duplicate key value')
    expect(out).not.toContain('a@b.c')
    expect(out).not.toContain('cause-secret')
  })

  it('keeps the stack frames after the params', () => {
    const out = serializeError(failedQuery()) as { stack: string }
    expect(out.stack).not.toContain('a@b.c')
    expect(out.stack).toMatch(/\n\s+at /)
  })

  it('passes a non-error through', () => {
    expect(serializeError('text')).toBe('text')
  })
})
