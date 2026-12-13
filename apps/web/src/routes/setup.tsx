import { useQueryClient } from '@tanstack/react-query'
import { createFileRoute, notFound, useNavigate } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { AuthForegroundCard } from '@/components/auth/auth-foreground-card'
import { AuthLayout } from '@/components/auth/auth-layout'
import { setupCodeOf } from '@/features/auth/guards'
import { sessionQueryOptions } from '@/features/auth/queries'
import { SetupForm } from '@/features/auth/setup-form'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const SetupPage = (): JSX.Element => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { code } = Route.useRouteContext()
  const [closed, setClosed] = useState(code === 'SETUP_EXPIRED')

  if (closed) {
    return (
      <AuthLayout>
        <AuthForegroundCard
          title={m.setup_expired_title()}
          subtitle={m.setup_expired_subtitle()}
        >
          <code className="block rounded-md bg-shade/40 px-3 py-2 font-mono text-sm">
            {m.setup_expired_command()}
          </code>
        </AuthForegroundCard>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <AuthForegroundCard title={m.setup_title()} subtitle={m.setup_subtitle()}>
        <SetupForm
          onClosed={() => {
            setClosed(true)
          }}
          onComplete={() => {
            queryClient.clear()
            toast.success(m.setup_success())
            void navigate({ to: '/login' })
          }}
        />
      </AuthForegroundCard>
    </AuthLayout>
  )
}

export const Route = createFileRoute('/setup')({
  beforeLoad: async ({ context }) => {
    try {
      await context.queryClient.fetchQuery(sessionQueryOptions)
    } catch (error) {
      const code = setupCodeOf(error)
      if (code) return { code }
    }
    throw notFound()
  },
  component: SetupPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.title_setup()) }] }
  },
})
