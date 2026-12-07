import type { JSX } from 'react'
import { useRouter } from '@tanstack/react-router'
import type { ErrorComponentProps } from '@tanstack/react-router'
import { m } from '@/paraglide/messages.js'
import { errorMessage } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { AuthLayout } from '@/components/auth/auth-layout'
import { AuthForegroundCard } from '@/components/auth/auth-foreground-card'

export const RouteError = ({ error }: ErrorComponentProps): JSX.Element => {
  const router = useRouter()

  return (
    <AuthLayout>
      <AuthForegroundCard
        title={m.error_load_title()}
        subtitle={errorMessage(error)}
      >
        <Button
          variant="subtle"
          size="md"
          className="w-full"
          onClick={() => {
            void router.invalidate()
          }}
        >
          {m.common_retry()}
        </Button>
      </AuthForegroundCard>
    </AuthLayout>
  )
}
