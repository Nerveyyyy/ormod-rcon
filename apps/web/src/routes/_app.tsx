import { createFileRoute, Outlet, useNavigate } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { RouteError } from '@/components/layout/route-error'
import { DashboardShell } from '@/components/layout/dashboard-shell'
import { requireSession } from '@/features/auth/guards'
import { useSignOut } from '@/features/auth/queries'
import { endSession } from '@/features/auth/session'
import { errorMessage } from '@/lib/errors'

const AppLayout = (): JSX.Element => {
  const signOut = useSignOut()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  return (
    <DashboardShell
      signingOut={signOut.isPending}
      onSignOut={() => {
        signOut.mutate(undefined, {
          onSuccess: () => {
            void endSession(navigate, queryClient)
          },
          onError: (error) => {
            toast.error(errorMessage(error))
          },
        })
      }}
    >
      <Outlet />
    </DashboardShell>
  )
}

export const Route = createFileRoute('/_app')({
  beforeLoad: requireSession,
  component: AppLayout,
  errorComponent: RouteError,
})
