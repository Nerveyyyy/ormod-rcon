import { queryOptions, useMutation } from '@tanstack/react-query'
import { authClient, unwrap } from '@/lib/auth-client'

export const oauthClientQueryOptions = (clientId: string) => {
  return queryOptions({
    queryKey: ['oauth-client', clientId],
    queryFn: async () => {
      return unwrap(
        await authClient.oauth2.publicClient({
          query: { client_id: clientId },
        })
      )
    },
  })
}

// better-auth answers with the client's redirect, and its client follows it
export const useConsent = () => {
  return useMutation({
    mutationFn: async (accept: boolean) => {
      return unwrap(await authClient.oauth2.consent({ accept }))
    },
  })
}
