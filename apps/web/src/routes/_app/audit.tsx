import { createFileRoute } from '@tanstack/react-router'
import type { JSX } from 'react'
import { StubPage } from '@/components/layout/stub-page'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const Page = (): JSX.Element => {
  return (
    <StubPage
      title={m.nav_audit()}
      crumbs={[<CommunityCrumb key="community" />, m.nav_audit()]}
    />
  )
}

export const Route = createFileRoute('/_app/audit')({
  component: Page,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_audit()) }] }
  },
})
