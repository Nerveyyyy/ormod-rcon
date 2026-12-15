import type { Server } from '@ormod/api/schemas/servers'
import type { Permissions as AuthPermissions } from '@ormod/auth/permissions'
import { hasRole, can as roleCan, serverRoles } from '@ormod/auth/permissions'
import type { QueryClient } from '@tanstack/react-query'
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { communityQueryOptions } from '@/features/community/queries'
import { useAllServers } from '@/features/servers/order'
import { allServersQueryOptions } from '@/features/servers/queries'
import { authClient } from '@/lib/auth-client'
import { activeRoleQueryOptions } from './queries'

type Permissions = Parameters<
  typeof authClient.organization.checkRolePermission
>[0]['permissions']

// a member without the second factor the community requires only reads
const isRead = (permissions: object): boolean => {
  return Object.values(permissions)
    .flat()
    .every((action) => {
      return action === 'read'
    })
}

export const useViewOnly = (): boolean => {
  return useQuery(communityQueryOptions).data?.viewOnly ?? false
}

// The role alone. For a page a view-only member may still open, though the
// permission it asks for is a write.
export const useRoleCan = (permissions: Permissions): boolean => {
  const { data } = useQuery(activeRoleQueryOptions)
  if (!data) return false
  return authClient.organization.checkRolePermission({
    role: data.role,
    permissions,
  })
}

// Hides what the caller cannot do. The api still checks every request.
export const useCan = (permissions: Permissions): boolean => {
  const viewOnly = useViewOnly()
  return useRoleCan(permissions) && (!viewOnly || isRead(permissions))
}

// the role alone, like useRoleCan
export const roleCanInRoute = async (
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

export const canInRoute = async (
  queryClient: QueryClient,
  permissions: Permissions
): Promise<boolean> => {
  if (!(await roleCanInRoute(queryClient, permissions))) return false
  if (isRead(permissions)) return true
  const { viewOnly } = await queryClient.ensureQueryData(communityQueryOptions)
  return !viewOnly
}

interface ServerRow {
  id: string
  role: Server['role']
}

export interface Access<T extends ServerRow> {
  // on that server
  can: (serverId: string | undefined, permissions: AuthPermissions) => boolean
  // on at least one server
  canAny: (permissions: AuthPermissions) => boolean
  // on every one of them. An empty list means every server of the community,
  // and only the community role vouches for servers the caller cannot see.
  canEvery: (
    serverIds: readonly string[],
    permissions: AuthPermissions
  ) => boolean
  // on every server, so "all servers" is safe to send
  canAll: (permissions: AuthPermissions) => boolean
  serversWhere: (permissions: AuthPermissions) => T[]
}

// Mirrors the api's gate: the community role, or the role on that server.
// Owners and admins come back as manager on every server row.
export const accessFor = <T extends ServerRow>(
  role: string | undefined,
  servers: readonly T[] | undefined,
  viewOnly = false
): Access<T> => {
  const rows = servers ?? []
  const canAll = (permissions: AuthPermissions): boolean => {
    return (
      role !== undefined &&
      (!viewOnly || isRead(permissions)) &&
      roleCan(role, permissions)
    )
  }
  const onRow = (row: T | undefined, permissions: AuthPermissions): boolean => {
    return (
      row !== undefined &&
      (!viewOnly || isRead(permissions)) &&
      serverRoles[row.role].authorize(permissions).success
    )
  }
  const can = (
    serverId: string | undefined,
    permissions: AuthPermissions
  ): boolean => {
    if (role === undefined) return false
    if (canAll(permissions)) return true
    const row = rows.find((item) => {
      return item.id === serverId
    })
    return onRow(row, permissions)
  }
  return {
    can,
    canAny: (permissions) => {
      return (
        canAll(permissions) ||
        (role !== undefined &&
          rows.some((row) => {
            return onRow(row, permissions)
          }))
      )
    },
    canEvery: (serverIds, permissions) => {
      if (canAll(permissions)) return true
      return (
        serverIds.length > 0 &&
        serverIds.every((serverId) => {
          return can(serverId, permissions)
        })
      )
    },
    canAll,
    serversWhere: (permissions) => {
      return rows.filter((row) => {
        return can(row.id, permissions)
      })
    },
  }
}

// A member with no server role would only meet 403s on these pages. They all
// ask for a read, which view-only leaves alone.
export const canAnyInRoute = async (
  queryClient: QueryClient,
  permissions: AuthPermissions
): Promise<boolean> => {
  const [active, servers] = await Promise.all([
    queryClient.ensureQueryData(activeRoleQueryOptions),
    queryClient.ensureQueryData(allServersQueryOptions),
  ])
  return accessFor(active?.role, servers).canAny(permissions)
}

export const useAccess = (): Access<Server> => {
  const { data: active } = useQuery(activeRoleQueryOptions)
  const servers = useAllServers()
  const viewOnly = useViewOnly()
  const role = active?.role
  return useMemo(() => {
    return accessFor(role, servers, viewOnly)
  }, [role, servers, viewOnly])
}

// A few actions name the owner rather than a permission. All of them write.
export const useIsOwner = (): boolean => {
  const { data } = useQuery(activeRoleQueryOptions)
  const viewOnly = useViewOnly()
  return data ? !viewOnly && hasRole(data.role, 'owner') : false
}

export const useServerCan = (
  serverId: string | undefined,
  permissions: AuthPermissions
): boolean => {
  return useAccess().can(serverId, permissions)
}
