import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query'
import { createRouter, RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'sonner'
import { Pending } from '@/components/layout/pending'
import { createSessionLostHandler } from '@/features/auth/session'
import { communityQueryOptions } from '@/features/community/queries'
import { ApiError } from '@/lib/api'
import { shouldRetry } from '@/lib/query-retry'
import { routeTree } from './routeTree.gen'
import '@fontsource/fira-sans/400.css'
import '@fontsource/fira-sans/500.css'
import '@fontsource/fira-sans/600.css'
import '@fontsource/saira-extra-condensed/700.css'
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
      // the owner turned the rule on while this page was open
      if (
        error instanceof ApiError &&
        error.code === 'SECOND_FACTOR_REQUIRED'
      ) {
        void queryClient.invalidateQueries({
          queryKey: communityQueryOptions.queryKey,
        })
      }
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
      <Toaster
        position="bottom-center"
        theme="dark"
        toastOptions={{
          classNames: {
            toast:
              'bg-toast! border-line-2! text-fg! rounded-lg! text-sm! font-sans! shadow-[var(--float-shadow)]!',
            error: 'text-bad!',
          },
        }}
      />
    </QueryClientProvider>
  </StrictMode>
)
