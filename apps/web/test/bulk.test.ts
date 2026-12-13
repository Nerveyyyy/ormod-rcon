import { describe, expect, it } from 'vitest'
import { summarize } from '@/features/servers/bulk'

describe('summarize', () => {
  it('counts every request that succeeded', () => {
    const summary = summarize([
      { status: 'fulfilled', value: undefined },
      { status: 'fulfilled', value: undefined },
    ])
    expect(summary).toEqual({ ok: 2, failed: 0, error: undefined })
  })

  it('keeps the first failure for the dialog', () => {
    const first = new Error('first')
    const summary = summarize([
      { status: 'fulfilled', value: undefined },
      { status: 'rejected', reason: first },
      { status: 'rejected', reason: new Error('second') },
    ])
    expect(summary.ok).toBe(1)
    expect(summary.failed).toBe(2)
    expect(summary.error).toBe(first)
  })
})
