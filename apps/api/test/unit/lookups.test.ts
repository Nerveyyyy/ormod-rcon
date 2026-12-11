import { afterEach, describe, expect, it, vi } from 'vitest'
import { lookupIps } from '../../src/plugins/app/lookups.js'

// nothing is cached yet and every write succeeds
const db = {
  select: () => {
    return {
      from: () => {
        return {
          where: async () => {
            return []
          },
        }
      },
    }
  },
  insert: () => {
    return {
      values: () => {
        return { onConflictDoUpdate: async () => {} }
      },
    }
  },
}

describe('lookupIps', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const stubFetch = (status = 200) => {
    const fetchStub = vi.fn(async (_url: string) => {
      return Response.json([{ status: 'success', query: '1.1.1.1' }], {
        status,
      })
    })
    vi.stubGlobal('fetch', fetchStub)
    return fetchStub
  }

  it('uses the free http endpoint without a key and https with one', async () => {
    const free = stubFetch()
    await lookupIps(db as never, undefined, ['1.1.1.1'])
    expect(String(free.mock.calls[0]?.[0])).toMatch(
      /^http:\/\/ip-api\.com\/batch\?/
    )
    const paid = stubFetch()
    await lookupIps(db as never, 'secret', ['1.1.1.1'])
    expect(String(paid.mock.calls[0]?.[0])).toMatch(
      /^https:\/\/pro\.ip-api\.com\/batch\?.*key=secret/
    )
  })

  it('keeps the key out of the error when the request fails', async () => {
    stubFetch(500)
    const failure = await lookupIps(db as never, 'secret', ['1.1.1.1']).catch(
      (err: Error) => {
        return err
      }
    )
    expect(failure).toBeInstanceOf(Error)
    expect((failure as Error).message).not.toContain('secret')
  })
})
