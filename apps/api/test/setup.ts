import { vi } from 'vitest'

vi.mock('@ormod/database', async (importOriginal) => {
  const { fakeDatabase } = await import('./helpers/fake-database.js')
  return fakeDatabase(await importOriginal())
})
vi.mock('@ormod/redis', () => {
  return import('./helpers/fake-redis.js')
})

vi.mock('@ormod/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ormod/auth')>()
  const { fakeAuth } = await import('./helpers/fake-auth.js')
  return {
    ...actual,
    createAuth: () => {
      return fakeAuth()
    },
  }
})
