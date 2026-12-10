import { createFileRoute, Outlet } from '@tanstack/react-router'
import type { JSX } from 'react'
import { RouteError } from '@/components/layout/route-error'
import { AppLayout } from '@/components/layout/app-layout'
import { requireSession } from '@/features/auth/guards'

const AppRoute = (): JSX.Element => {
  return (
    <AppLayout>
      <Outlet />
    </AppLayout>
  )
}

export const Route = createFileRoute('/_app')({
  beforeLoad: requireSession,
  component: AppRoute,
  errorComponent: RouteError,
})
