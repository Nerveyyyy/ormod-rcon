import type { Invitation } from '@ormod/api/schemas/invitations'
import type { ServerRole } from '@ormod/api/schemas/servers'
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { refetchSession } from '@/features/auth/queries'
import { ApiError, api } from '@/lib/api'
import { authClient, unwrap } from '@/lib/auth-client'

const MEMBERS_KEY = ['members'] as const

export const pendingInvitationsQueryOptions = queryOptions({
  queryKey: [...MEMBERS_KEY, 'invitations'],
  queryFn: async () => {
    const all = unwrap(await authClient.organization.listInvitations())
    const now = new Date()
    return (all ?? []).filter((invitation) => {
      return (
        invitation.status === 'pending' && new Date(invitation.expiresAt) > now
      )
    })
  },
})

export const invitationQueryOptions = (invitationId: string) => {
  return queryOptions({
    queryKey: [...MEMBERS_KEY, 'invitation', invitationId],
    queryFn: () => {
      return api<Invitation>(
        `/api/invitations/${encodeURIComponent(invitationId)}`
      )
    },
    retry: (count, error) => {
      return !(error instanceof ApiError) && count < 2
    },
  })
}

export const useInviteMember = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      email,
      role,
      serverRoles,
    }: {
      email: string
      role: 'admin' | 'member'
      serverRoles: { serverId: string | null; role: ServerRole }[]
    }) => {
      return unwrap(
        await authClient.organization.inviteMember({
          email,
          role,
          serverRoles,
        })
      )
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({ queryKey: MEMBERS_KEY })
    },
  })
}

export const useCancelInvitation = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ invitationId }: { invitationId: string }) => {
      return unwrap(
        await authClient.organization.cancelInvitation({ invitationId })
      )
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({ queryKey: MEMBERS_KEY })
    },
  })
}

export const useAcceptInvitation = () => {
  const queryClient = useQueryClient()
  return useMutation({
    meta: { authFlow: true },
    mutationFn: async ({
      invitationId,
      name,
      email,
      password,
    }: {
      invitationId: string
      name: string
      email: string
      password: string
    }) => {
      return unwrap(
        await authClient.signUp.email(
          { name, email, password },
          { body: { invitationId } }
        )
      )
    },
    onSuccess: (): Promise<void> => {
      return refetchSession(queryClient)
    },
  })
}
