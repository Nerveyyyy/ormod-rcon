import type { QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ApiError } from '@/lib/api'
import { m } from '@/paraglide/messages.js'
import { sessionQueryOptions } from './queries'

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: { authFlow?: boolean }
    mutationMeta: { authFlow?: boolean }
  }
}

type NavigateToLogin = (options: {
  to: '/login'
  search: { redirect?: string }
  replace?: boolean
}) => Promise<unknown>

interface SessionRouter {
  state: { location: { pathname: string; href: string } }
  navigate: NavigateToLogin
}

export const isSessionLost = (error: unknown): boolean => {
  return (
    error instanceof ApiError &&
    (error.statusCode === 401 ||
      (error.statusCode === 403 && error.code === 'PASSWORD_CHANGE_REQUIRED'))
  )
}

// order matters: clearing before the navigation makes mounted pages refetch
// and flash 401 errors
export const endSession = async (
  navigate: NavigateToLogin,
  queryClient: QueryClient,
  redirect?: string
): Promise<void> => {
  queryClient.removeQueries({ queryKey: sessionQueryOptions.queryKey })
  await navigate({
    to: '/login',
    search: redirect ? { redirect } : {},
    replace: true,
  })
  queryClient.clear()
}

export const createSessionLostHandler = (
  getRouter: () => SessionRouter,
  queryClient: QueryClient
): ((
  error: unknown,
  owner: { meta?: { authFlow?: boolean } }
) => Promise<void>) => {
  let ending = false
  return async (error, owner): Promise<void> => {
    if (ending || !isSessionLost(error) || owner.meta?.authFlow) return
    const router = getRouter()
    if (router.state.location.pathname === '/login') return
    ending = true
    toast(
      error instanceof ApiError && error.statusCode === 401
        ? m.error_signed_out()
        : m.error_password_change_required()
    )
    try {
      await endSession(router.navigate, queryClient, router.state.location.href)
    } finally {
      ending = false
    }
  }
}
