import type { JSX } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { m } from '@/paraglide/messages.js'
import { Button } from '@/components/ui/button'
import { AuthLayout } from '@/components/auth/auth-layout'
import { AuthForegroundCard } from '@/components/auth/auth-foreground-card'
import { AppLayout } from '@/components/layout/app-layout'
import { Pending } from '@/components/layout/pending'
import { sessionQueryOptions } from '@/features/auth/queries'

export const NotFound = (): JSX.Element => {
  const session = useQuery(sessionQueryOptions)

  if (session.isPending) return <Pending />

  if (session.data && !session.data.user.mustChangePassword) {
    return (
      <AppLayout>
        <div className="space-y-4">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold text-foreground">
              {m.notfound_title()}
            </h1>
            <p className="text-muted-foreground">{m.notfound_subtitle()}</p>
          </div>
          <Button asChild variant="subtle" size="md">
            <Link to="/">{m.notfound_home()}</Link>
          </Button>
        </div>
      </AppLayout>
    )
  }

  return (
    <AuthLayout>
      <AuthForegroundCard
        title={m.notfound_title()}
        subtitle={m.notfound_subtitle()}
      >
        <Button asChild variant="subtle" size="md" className="w-full">
          <Link to="/">{m.notfound_home()}</Link>
        </Button>
      </AuthForegroundCard>
    </AuthLayout>
  )
}
