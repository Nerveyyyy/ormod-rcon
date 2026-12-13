import type { ErrorComponentProps } from '@tanstack/react-router'
import { useRouter } from '@tanstack/react-router'
import type { JSX } from 'react'
import { AuthForegroundCard } from '@/components/auth/auth-foreground-card'
import { AuthLayout } from '@/components/auth/auth-layout'
import { Button } from '@/components/ui/button'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'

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
