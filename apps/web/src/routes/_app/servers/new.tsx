import type { CreateServerBody } from '@ormod/api/schemas/servers'
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import type { JSX } from 'react'
import { toast } from 'sonner'
import { TitleStrip } from '@/components/ui/title-strip'
import { canInRoute } from '@/features/auth/permissions'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { useCreateServer } from '@/features/servers/queries'
import { ServerForm } from '@/features/servers/server-form'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const NewServerPage = (): JSX.Element => {
  const navigate = useNavigate()
  const create = useCreateServer()

  return (
    <>
      <TitleStrip
        title={m.servers_new_title()}
        crumbs={[<CommunityCrumb key="community" />, m.servers_new_title()]}
      />
      <div className="px-5 pt-6 pb-12 nav:px-10">
        <ServerForm
          pending={create.isPending}
          error={create.error}
          onSubmit={(body) => {
            // the form requires a password when it creates
            create.mutate(body as CreateServerBody, {
              onSuccess: (server): void => {
                toast.success(m.servers_created())
                void navigate({
                  to: '/servers/$serverId',
                  params: { serverId: server.id },
                })
              },
            })
          }}
        />
      </div>
    </>
  )
}

export const Route = createFileRoute('/_app/servers/new')({
  beforeLoad: async ({ context }) => {
    if (!(await canInRoute(context.queryClient, { server: ['create'] }))) {
      throw redirect({ to: '/' })
    }
  },
  component: NewServerPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.servers_new_title()) }] }
  },
})
