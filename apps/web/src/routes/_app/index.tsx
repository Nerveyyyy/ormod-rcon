import { createFileRoute } from '@tanstack/react-router'
import type { JSX } from 'react'
import { m } from '@/paraglide/messages.js'
import { pageTitle } from '@/lib/page-title'

const HomePage = (): JSX.Element => {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold text-foreground">
        {m.common_home()}
      </h1>
      <p className="text-muted-foreground">
        {m.home_welcome({ brand: m.common_brand() })}
      </p>
    </div>
  )
}

export const Route = createFileRoute('/_app/')({
  component: HomePage,
  head: () => {
    return { meta: [{ title: pageTitle(m.common_home()) }] }
  },
})
