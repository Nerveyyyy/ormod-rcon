import { vi } from 'vitest'

type AuthClientModule = typeof import('@/lib/auth-client')

// for a vi.mock factory: `vi.mock('@/lib/auth-client', async () => {
// const { mockAuthClient } = await import('./helpers/auth-client')
// return mockAuthClient({ getSession }) })`. Pass a function to build the
// stub from the real client
export const mockAuthClient = async (
  stub:
    | Record<string, unknown>
    | ((original: AuthClientModule['authClient']) => Record<string, unknown>)
): Promise<Record<string, unknown>> => {
  const original = await vi.importActual<AuthClientModule>('@/lib/auth-client')
  return {
    ...original,
    authClient: typeof stub === 'function' ? stub(original.authClient) : stub,
  }
}
