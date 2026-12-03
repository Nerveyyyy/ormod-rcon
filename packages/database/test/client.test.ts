import { describe, expect, it } from 'vitest'
import { createDatabase } from '../src/client.js'

describe('createDatabase', () => {
  it('throws a clear error when postgres is unreachable', async () => {
    await expect(
      createDatabase({
        connectionString: 'postgres://user:pass@127.0.0.1:1/none',
        max: 1,
      })
    ).rejects.toThrow(/cannot connect to postgres/)
  })

  it('throws the same error when the host name does not resolve', async () => {
    await expect(
      createDatabase({
        connectionString: 'postgres://user:pass@ormod-missing.invalid:5432/x',
        max: 1,
      })
    ).rejects.toThrow(/cannot connect to postgres at ormod-missing\.invalid/)
  }, 15_000)
})
