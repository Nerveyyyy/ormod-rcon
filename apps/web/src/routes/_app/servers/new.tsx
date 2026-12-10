import type { JSX } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import type { CreateServerBody } from '@ormod/api/schemas/servers'
import { m } from '@/paraglide/messages.js'
import { pageTitle } from '@/lib/page-title'
import { useCreateServer } from '@/features/servers/queries'
import { ServerForm } from '@/features/servers/server-form'

const NewServerPage = (): JSX.Element => {
  const navigate = useNavigate()
  const create = useCreateServer()

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-foreground">
        {m.servers_new_title()}
      </h1>
      <ServerForm
        pending={create.isPending}
        error={create.error}
        onSubmit={(body) => {
          // the form requires a password when it creates
          create.mutate(body as CreateServerBody, {
            onSuccess: (): void => {
              toast.success(m.servers_created())
              void navigate({ to: '/servers' })
            },
          })
        }}
      />
    </div>
  )
}

export const Route = createFileRoute('/_app/servers/new')({
  component: NewServerPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.servers_new_title()) }] }
  },
})
