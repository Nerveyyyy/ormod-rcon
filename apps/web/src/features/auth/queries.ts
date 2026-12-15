import type { SetupBody } from '@ormod/api/schemas/setup'
import type { QueryClient } from '@tanstack/react-query'
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { ApiError, api } from '@/lib/api'
import { authClient, unwrap } from '@/lib/auth-client'
import { SessionNotSavedError } from '@/lib/errors'

const AUTH_KEY = ['auth'] as const

export const sessionQueryOptions = queryOptions({
  queryKey: [...AUTH_KEY, 'session'],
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
    queryKey: sessionQueryOptions.queryKey,
    refetchType: 'all',
  })
}

// no session right after a successful sign-in means the browser dropped the
// cookie
export const refetchSession = async (
  queryClient: QueryClient
): Promise<void> => {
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

// what the code step may offer, from the answer to a correct password
export interface Challenge {
  passkey?: boolean
  trustDevice?: boolean
}

export type SignInStep =
  | { step: 'done' | 'passkey' }
  | { step: 'twoFactor'; challenge: Challenge }

export const signInStep = (data: object | null): SignInStep => {
  if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect) {
    const { passkey, trustDevice } = data as Challenge
    return { step: 'twoFactor', challenge: { passkey, trustDevice } }
  }
  if (data && 'passkeyRequired' in data) return { step: 'passkey' }
  return { step: 'done' }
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
      // no session until the second step, so there is nothing to refresh
      if (signInStep(data).step !== 'done') return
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

export const useSetup = () => {
  return useMutation({
    meta: { authFlow: true },
    mutationFn: (body: SetupBody) => {
      return api<undefined>('/api/setup', { method: 'POST', body })
    },
  })
}

export const activeRoleQueryOptions = queryOptions({
  queryKey: [...AUTH_KEY, 'active-role'],
  queryFn: async () => {
    return unwrap(await authClient.organization.getActiveMemberRole())
  },
  staleTime: Infinity,
})
