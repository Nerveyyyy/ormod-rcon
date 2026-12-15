import { IconLock } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { m } from '@/paraglide/messages.js'
import { useViewOnly } from './permissions'

export const ViewOnlyBanner = (): JSX.Element | null => {
  if (!useViewOnly()) return null
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-line bg-side px-5 py-2.5 text-[14.5px] text-fg nav:px-10"
    >
      <IconLock size={17} className="text-watch" aria-hidden="true" />
      <span>{m.auth_viewonly_banner()}</span>
      <Link
        to="/account"
        className="font-medium text-accent underline-offset-4 hover:underline"
      >
        {m.auth_viewonly_link()}
      </Link>
    </div>
  )
}
