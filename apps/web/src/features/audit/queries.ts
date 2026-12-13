import type { AuditEntry, ListAuditLogQuery } from '@ormod/api/schemas/audit'
import { infiniteQueryOptions } from '@tanstack/react-query'
import type { z } from 'zod'
import { api } from '@/lib/api'

export type AuditRow = z.output<typeof AuditEntry>

export interface AuditFilters {
  serverId?: string
  actorId?: string
  action?: string
}

export const auditQueryOptions = (filters: AuditFilters) => {
  return infiniteQueryOptions({
    queryKey: ['audit', 'list', filters],
    queryFn: ({ pageParam }) => {
      const query = {
        ...filters,
        limit: 50,
        cursor: pageParam,
      } satisfies Partial<z.input<typeof ListAuditLogQuery>>
      return api<{ items: AuditRow[]; nextCursor: string | null }>(
        '/api/audit',
        { query }
      )
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => {
      return page.nextCursor ?? undefined
    },
  })
}
