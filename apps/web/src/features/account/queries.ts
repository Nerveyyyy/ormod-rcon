import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { refetchUser } from '@/features/auth/queries'
import { authClient, unwrap } from '@/lib/auth-client'

const ACCOUNT_KEY = ['account'] as const

export const passkeysQueryOptions = queryOptions({
  queryKey: [...ACCOUNT_KEY, 'passkeys'],
  queryFn: async () => {
    return unwrap(await authClient.passkey.listUserPasskeys())
  },
})

export const useAddPasskey = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ name }: { name: string }) => {
      return unwrap(
        await authClient.passkey.addPasskey({ name: name || undefined })
      )
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({ queryKey: ACCOUNT_KEY })
    },
  })
}

export const useDeletePasskey = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id }: { id: string }) => {
      return unwrap(await authClient.passkey.deletePasskey({ id }))
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({ queryKey: ACCOUNT_KEY })
    },
  })
}

export const useChangeEmail = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      newEmail,
      password,
    }: {
      newEmail: string
      password: string
    }) => {
      return unwrap(
        await authClient.changeEmail({ newEmail }, { body: { password } })
      )
    },
    onSuccess: (): Promise<void> => {
      return refetchUser(queryClient)
    },
  })
}

export const useEnableTwoFactor = () => {
  return useMutation({
    mutationFn: async ({ password }: { password: string }) => {
      return unwrap(await authClient.twoFactor.enable({ password }))
    },
  })
}

export const useVerifyTotpSetup = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ code }: { code: string }) => {
      return unwrap(await authClient.twoFactor.verifyTotp({ code }))
    },
    onSuccess: (): Promise<void> => {
      return refetchUser(queryClient)
    },
  })
}

export const useDisableTwoFactor = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ password }: { password: string }) => {
      return unwrap(await authClient.twoFactor.disable({ password }))
    },
    onSuccess: (): Promise<void> => {
      return refetchUser(queryClient)
    },
  })
}
