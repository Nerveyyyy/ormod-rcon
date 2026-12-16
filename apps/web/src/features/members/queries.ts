import type { CommunityAdmins } from '@ormod/api/schemas/community/admins'
import type { Invitation } from '@ormod/api/schemas/invitations'
import type {
  ServerRoleGrant,
  ServerRoleList,
} from '@ormod/api/schemas/members/_memberId/server-roles'
import type { MemberSecondFactorsList } from '@ormod/api/schemas/members/second-factors'
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { refetchSession } from '@/features/auth/queries'
import type { Permission } from '@/features/servers/team/queries'
import { TEAM_KEY } from '@/features/servers/team/queries'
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

const listMembers = async (offset: number) => {
  const page = unwrap(
    await authClient.organization.listMembers({
      query: { limit: 100, offset },
    })
  )
  return page ?? { members: [], total: 0 }
}

type Member = Awaited<ReturnType<typeof listMembers>>['members'][number]

// better-auth pages by offset; a community fits in a few pages
export const membersQueryOptions = queryOptions({
  queryKey: [...MEMBERS_KEY, 'list'],
  queryFn: async () => {
    const members: Member[] = []
    let total = 0
    do {
      const page = await listMembers(members.length)
      total = page.total
      if (page.members.length === 0) break
      members.push(...page.members)
    } while (members.length < total)
    return members
  },
})

export const secondFactorsQueryOptions = queryOptions({
  queryKey: [...MEMBERS_KEY, 'second-factors'],
  queryFn: async () => {
    const { items } = await api<MemberSecondFactorsList>(
      '/api/members/second-factors'
    )
    return new Map(
      items.map((item) => {
        return [item.memberId, item]
      })
    )
  },
  // members add and remove theirs on their own account page
  staleTime: 0,
})

const serverRolesPath = (memberId: string): string => {
  return `/api/members/${encodeURIComponent(memberId)}/server-roles`
}

export const serverRolesQueryOptions = (memberId: string) => {
  return queryOptions({
    queryKey: [...MEMBERS_KEY, 'server-roles', memberId],
    queryFn: async () => {
      const { items } = await api<ServerRoleList>(serverRolesPath(memberId))
      return items
    },
  })
}

export const useSetServerRoles = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      memberId,
      items,
    }: {
      memberId: string
      items: ServerRoleGrant[]
    }) => {
      return api<ServerRoleList>(serverRolesPath(memberId), {
        method: 'PUT',
        body: { items },
      })
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({ queryKey: MEMBERS_KEY })
    },
  })
}

export const useUpdateMemberRole = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      memberId,
      role,
    }: {
      memberId: string
      role: 'admin' | 'member'
    }) => {
      return unwrap(
        await authClient.organization.updateMemberRole({ memberId, role })
      )
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({ queryKey: MEMBERS_KEY })
    },
  })
}

export const useRequirePasswordChange = () => {
  return useMutation({
    mutationFn: (memberId: string) => {
      return api<undefined>(
        `/api/members/${encodeURIComponent(memberId)}/require-password-change`,
        { method: 'POST' }
      )
    },
  })
}

export const useRemoveMember = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (memberId: string) => {
      return unwrap(
        await authClient.organization.removeMember({
          memberIdOrEmail: memberId,
        })
      )
    },
    onSuccess: (_data, memberId): Promise<void> => {
      // the member is gone, so its grants would refetch into a 404
      queryClient.removeQueries({
        queryKey: [...MEMBERS_KEY, 'server-roles', memberId],
      })
      return queryClient.invalidateQueries({ queryKey: MEMBERS_KEY })
    },
  })
}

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
      serverRoles: ServerRoleGrant[]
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
      captchaToken,
    }: {
      invitationId: string
      name: string
      email: string
      password: string
      captchaToken?: string
    }) => {
      return unwrap(
        await authClient.signUp.email(
          { name, email, password },
          {
            body: { invitationId },
            headers: captchaToken
              ? { 'x-captcha-response': captchaToken }
              : undefined,
          }
        )
      )
    },
    onSuccess: (): Promise<void> => {
      return refetchSession(queryClient)
    },
  })
}

export const gameAdminsQueryOptions = queryOptions({
  queryKey: [...MEMBERS_KEY, 'game-admins'],
  queryFn: () => {
    return api<CommunityAdmins>('/api/community/admins')
  },
})

const invalidateGameAdmins = (
  queryClient: ReturnType<typeof useQueryClient>
): Promise<unknown> => {
  return Promise.all([
    queryClient.invalidateQueries({
      queryKey: gameAdminsQueryOptions.queryKey,
    }),
    queryClient.invalidateQueries({ queryKey: TEAM_KEY }),
  ])
}

interface SaveResult {
  saved: number
  failed: string[]
  error: unknown
}

// One call per Steam ID, one after another. A failure does not stop the rest.
export const useSetGameAdmins = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      steamIds: string[]
      permission: Permission
    }): Promise<SaveResult> => {
      const result: SaveResult = { saved: 0, failed: [], error: null }
      for (const steamId of input.steamIds) {
        try {
          await api<unknown>(
            `/api/community/admins/${encodeURIComponent(steamId)}`,
            { method: 'PUT', body: { permission: input.permission } }
          )
          result.saved += 1
        } catch (error) {
          result.failed.push(steamId)
          result.error ??= error
        }
      }
      return result
    },
    onSettled: () => {
      return invalidateGameAdmins(queryClient)
    },
  })
}

export const useRemoveGameAdmin = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (steamId: string) => {
      return api<unknown>(
        `/api/community/admins/${encodeURIComponent(steamId)}`,
        { method: 'DELETE' }
      )
    },
    onSuccess: () => {
      return invalidateGameAdmins(queryClient)
    },
  })
}
