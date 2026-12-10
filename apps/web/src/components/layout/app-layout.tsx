import type { JSX, ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { DashboardShell } from '@/components/layout/dashboard-shell'
import { useSignOut } from '@/features/auth/queries'
import { endSession } from '@/features/auth/session'
import { errorMessage } from '@/lib/errors'

export const AppLayout = ({
  children,
}: {
  children: ReactNode
}): JSX.Element => {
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
      {children}
    </DashboardShell>
  )
}
