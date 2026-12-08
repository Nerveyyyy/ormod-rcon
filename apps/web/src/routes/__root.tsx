import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
} from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import type { JSX } from 'react'
import { m } from '@/paraglide/messages.js'
import { NotFound } from '@/components/layout/not-found'
import { RouteError } from '@/components/layout/route-error'

interface RouterContext {
  queryClient: QueryClient
}

const RootComponent = (): JSX.Element => {
  return (
    <>
      <HeadContent />
      <Outlet />
    </>
  )
}

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => {
    return { meta: [{ title: m.common_brand() }] }
  },
  component: RootComponent,
  errorComponent: RouteError,
  notFoundComponent: NotFound,
})
