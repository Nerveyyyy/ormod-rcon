import type { QueryKey } from '@tanstack/react-query'
import { sessionQueryOptions } from '@/features/auth/queries'

// widened so tests can seed a partial session
export const SESSION_KEY: QueryKey = sessionQueryOptions.queryKey
