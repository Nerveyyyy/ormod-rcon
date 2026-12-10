import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { createSessionLostHandler } from '@/features/auth/session'
import { shouldRetry } from '@/lib/query-retry'
import { Pending } from '@/components/layout/pending'
import { routeTree } from './routeTree.gen'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/big-shoulders-display'
import './styles/globals.css'

const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      void onSessionLost(error, query)
    },
  }),
  mutationCache: new MutationCache({
    onError: (error, _variables, _result, mutation) => {
      void onSessionLost(error, mutation)
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: shouldRetry,
    },
  },
})

const onSessionLost = createSessionLostHandler(() => {
  return router
}, queryClient)

const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  defaultPendingComponent: Pending,
  scrollRestoration: true,
  // the shell scrolls in main, not the window
  scrollToTopSelectors: ['#main'],
  context: {
    queryClient,
  },
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

const container = document.getElementById('root')
if (!container) {
  throw new Error('#root element not found in index.html')
}

createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster position="top-center" richColors theme="dark" />
    </QueryClientProvider>
  </StrictMode>
)
