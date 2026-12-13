import type { QueryClient } from '@tanstack/react-query'
import { useQuery } from '@tanstack/react-query'
import { authClient } from '@/lib/auth-client'
import { activeRoleQueryOptions } from './queries'

type Permissions = Parameters<
  typeof authClient.organization.checkRolePermission
>[0]['permissions']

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
