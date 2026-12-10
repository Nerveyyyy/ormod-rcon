import { redirect } from '@tanstack/react-router'
import type { ParsedLocation } from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/api'
import { sessionQueryOptions } from './queries'

interface GuardContext {
  queryClient: QueryClient
}

export const setupCodeOf = (error: unknown): string | undefined => {
  if (
    error instanceof ApiError &&
    (error.code === 'SETUP_REQUIRED' || error.code === 'SETUP_EXPIRED')
  ) {
    return error.code
  }
  return undefined
}

const sendToSetup = (error: unknown): never => {
  if (setupCodeOf(error)) throw redirect({ to: '/setup' })
  throw error
}

export const requireSession = async ({
  context,
  location,
}: {
  context: GuardContext
  location: Pick<ParsedLocation, 'href'>
}): Promise<void> => {
  const session = await context.queryClient
    .fetchQuery(sessionQueryOptions)
    .catch(sendToSetup)
  if (!session || session.user.mustChangePassword) {
    throw redirect({ to: '/login', search: { redirect: location.href } })
  }
}

export const redirectIfSignedIn = async ({
  context,
  search,
}: {
  context: GuardContext
  search: { redirect?: string; sig?: string }
}): Promise<void> => {
  const session = await context.queryClient
    .ensureQueryData(sessionQueryOptions)
    .catch(sendToSetup)
  // an OAuth sign-in step (prompt=login, max_age) lands here while signed in.
  // A forced account stays on /login, and the page picks the change-password
  // step from this cache, even after the OAuth flow's full page load
  if (search.sig || !session || session.user.mustChangePassword) return
  throw redirect({ href: search.redirect ?? '/' })
}
