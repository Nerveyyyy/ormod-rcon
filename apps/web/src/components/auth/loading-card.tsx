import type { JSX } from 'react'
import { m } from '@/paraglide/messages.js'
import { AuthForegroundCard } from './auth-foreground-card'

export const LoadingCard = (): JSX.Element => {
  return (
    <div role="status" className="w-full">
      <AuthForegroundCard title={m.common_loading()} />
    </div>
  )
}
