import type { JSX, ReactNode } from 'react'
import { TitleStrip } from '@/components/ui/title-strip'
import { m } from '@/paraglide/messages.js'

interface Props {
  title: string
  crumbs: ReactNode[]
}

export const StubPage = ({ title, crumbs }: Props): JSX.Element => {
  return (
    <>
      <TitleStrip title={title} crumbs={crumbs} />
      <p className="px-5 py-6 text-sm text-muted nav:px-10">
        {m.stub_next_slice()}
      </p>
    </>
  )
}
