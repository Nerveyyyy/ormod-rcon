import { createFileRoute } from '@tanstack/react-router'
import type { JSX } from 'react'
import { StubPage } from '@/components/layout/stub-page'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const Page = (): JSX.Element => {
  return (
    <StubPage
      title={m.nav_automation()}
      crumbs={[<CommunityCrumb key="community" />, m.nav_automation()]}
    />
  )
}

export const Route = createFileRoute('/_app/automation')({
  component: Page,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_automation()) }] }
  },
})
