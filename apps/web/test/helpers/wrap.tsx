import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { JSX, ReactNode } from 'react'
import { SESSION_KEY } from './session-key'

export const wrap = (node: ReactNode, session?: unknown): JSX.Element => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  if (session) client.setQueryData(SESSION_KEY, session)
  return <QueryClientProvider client={client}>{node}</QueryClientProvider>
}
