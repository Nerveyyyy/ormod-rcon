import type { QueryClient } from '@tanstack/react-query'
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { ApiError, apiFetch } from '@/lib/api'
import { authClient, unwrap } from '@/lib/auth-client'
import { SessionNotSavedError } from '@/lib/errors'

export const sessionKey = ['session'] as const

export const sessionQueryOptions = queryOptions({
  queryKey: sessionKey,
  queryFn: async () => {
    return unwrap(await authClient.getSession())
  },
  // the api checks the session on every request and a 401 signs out, so the
  // client only refetches when an auth flow changes it
  staleTime: Infinity,
  meta: { authFlow: true },
})

// the session query has no reactive observer, so invalidation alone never
// refetches it; force the refetch and await it so guards read fresh state
export const refetchUser = (queryClient: QueryClient): Promise<void> => {
  return queryClient.invalidateQueries({
    queryKey: sessionKey,
    refetchType: 'all',
  })
}

// no session right after a successful sign-in means the browser dropped the
// cookie
const refetchSession = async (queryClient: QueryClient): Promise<void> => {
  let session: Awaited<ReturnType<typeof authClient.getSession>>['data']
  try {
    session = await queryClient.fetchQuery({
      ...sessionQueryOptions,
      staleTime: 0,
    })
  } catch {
    // the sign-in went through; the route guard reads the session again
    return
  }
  if (!session) {
    throw new SessionNotSavedError()
  }
}

export const useSignIn = () => {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { authFlow: true },
    mutationFn: async ({
      email,
      password,
      captchaToken,
    }: {
      email: string
      password: string
      captchaToken?: string
    }) => {
      return unwrap(
        await authClient.signIn.email({
          email,
          password,
          fetchOptions: captchaToken
            ? { headers: { 'x-captcha-response': captchaToken } }
            : undefined,
        })
      )
    },
    onSuccess: async (data): Promise<void> => {
      // a 2FA challenge has no session yet, so there is nothing to refresh
      if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect) {
        return
      }
      await refetchSession(queryClient)
    },
  })
}

export const useVerifyTotp = () => {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { authFlow: true },
    mutationFn: async ({
      code,
      trustDevice,
    }: {
      code: string
      trustDevice: boolean
    }) => {
      return unwrap(
        await authClient.twoFactor.verifyTotp({ code, trustDevice })
      )
    },
    onSuccess: (): Promise<void> => {
      return refetchSession(queryClient)
    },
  })
}

export const useVerifyBackupCode = () => {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { authFlow: true },
    mutationFn: async ({ code }: { code: string }) => {
      return unwrap(await authClient.twoFactor.verifyBackupCode({ code }))
    },
    onSuccess: (): Promise<void> => {
      return refetchSession(queryClient)
    },
  })
}

export const useChangePassword = () => {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { authFlow: true },
    mutationFn: async ({
      currentPassword,
      newPassword,
    }: {
      currentPassword: string
      newPassword: string
    }) => {
      return unwrap(
        await authClient.changePassword({
          currentPassword,
          newPassword,
          revokeOtherSessions: true,
        })
      )
    },
    onSuccess: (): Promise<void> => {
      return refetchUser(queryClient)
    },
  })
}

export const useSignOut = () => {
  return useMutation({
    meta: { authFlow: true },
    mutationFn: async (): Promise<void> => {
      try {
        unwrap(await authClient.signOut())
      } catch (error) {
        // the session is already gone
        if (!(error instanceof ApiError && error.statusCode === 401)) {
          throw error
        }
      }
    },
  })
}

export const useSignInPasskey = () => {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { authFlow: true },
    mutationFn: async () => {
      return unwrap(await authClient.signIn.passkey())
    },
    onSuccess: (): Promise<void> => {
      return refetchSession(queryClient)
    },
  })
}

export interface SetupInput {
  communityName: string
  name: string
  email: string
  password: string
}

export const useSetup = () => {
  return useMutation({
    meta: { authFlow: true },
    mutationFn: async (input: SetupInput): Promise<void> => {
      const res = await apiFetch('/api/setup', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(input),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => {
          return {}
        })) as {
          message?: string
          code?: string
        }
        throw new ApiError(
          res.status,
          body.message ?? 'Request failed',
          body.code
        )
      }
    },
  })
}
