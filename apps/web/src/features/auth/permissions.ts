import { queryOptions, useQuery } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { authClient, unwrap } from '@/lib/auth-client'

type Permissions = Parameters<
  typeof authClient.organization.checkRolePermission
>[0]['permissions']

const activeRoleQueryOptions = queryOptions({
  queryKey: ['active-member-role'],
  queryFn: async () => {
    return unwrap(await authClient.organization.getActiveMemberRole())
  },
  staleTime: Infinity,
})

// Hides what the role cannot do. The api still checks every request.
export const useCan = (permissions: Permissions): boolean => {
  const { data } = useQuery(activeRoleQueryOptions)
  if (!data) return false
  return authClient.organization.checkRolePermission({
    role: data.role,
    permissions,
  })
}

export const canInRoute = async (
  queryClient: QueryClient,
  permissions: Permissions
): Promise<boolean> => {
  const active = await queryClient.ensureQueryData(activeRoleQueryOptions)
  if (!active) return false
  return authClient.organization.checkRolePermission({
    role: active.role,
    permissions,
  })
}
