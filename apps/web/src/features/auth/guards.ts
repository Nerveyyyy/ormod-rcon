import { redirect } from '@tanstack/react-router'
import type { ParsedLocation } from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import { sessionQueryOptions } from './queries'

interface GuardContext {
  queryClient: QueryClient
}

export const requireSession = async ({
  context,
  location,
}: {
  context: GuardContext
  location: Pick<ParsedLocation, 'href'>
}): Promise<void> => {
  const session = await context.queryClient.fetchQuery(sessionQueryOptions)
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
  // an OAuth sign-in step (prompt=login, max_age) lands here while signed in
  if (search.sig) return
  const session = await context.queryClient.ensureQueryData(sessionQueryOptions)
  // a forced account stays on /login to render the change-password step
  if (session && !session.user.mustChangePassword) {
    throw redirect({ href: search.redirect ?? '/' })
  }
}
