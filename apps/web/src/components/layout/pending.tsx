import type { JSX } from 'react'
import { m } from '@/paraglide/messages.js'

export const Pending = (): JSX.Element => {
  return (
    <div
      role="status"
      className="flex min-h-screen items-center justify-center text-sm text-muted-foreground"
    >
      {m.common_loading()}
    </div>
  )
}
