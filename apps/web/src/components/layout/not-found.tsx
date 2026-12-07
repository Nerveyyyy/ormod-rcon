import type { JSX } from 'react'
import { Link } from '@tanstack/react-router'
import { m } from '@/paraglide/messages.js'
import { Button } from '@/components/ui/button'
import { AuthLayout } from '@/components/auth/auth-layout'
import { AuthForegroundCard } from '@/components/auth/auth-foreground-card'

export const NotFound = (): JSX.Element => {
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
