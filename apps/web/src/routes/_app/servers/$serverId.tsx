import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, notFound, useNavigate } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { useCan } from '@/features/auth/permissions'
import {
  serverQueryOptions,
  useDeleteServer,
  useUpdateServer,
} from '@/features/servers/queries'
import { ServerForm } from '@/features/servers/server-form'
import { ApiError } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

interface Props {
  id: string
}

const DeleteServer = ({ id }: Props): JSX.Element => {
  const navigate = useNavigate()
  const remove = useDeleteServer(id)
  const [confirming, setConfirming] = useState(false)

  return (
    <section className="max-w-xl space-y-3 border-t border-border pt-6">
      {remove.error && <FormError>{errorMessage(remove.error)}</FormError>}
      {confirming ? (
        <div className="flex items-center gap-3">
          <span className="text-sm text-foreground">
            {m.servers_delete_prompt()}
          </span>
          <Button
            variant="outline"
            disabled={remove.isPending}
            onClick={() => {
              remove.mutate(undefined, {
                onSuccess: (): void => {
                  toast.success(m.servers_deleted())
                  void navigate({ to: '/servers' })
                },
              })
            }}
          >
            {remove.isPending
              ? m.servers_deleting()
              : m.servers_delete_confirm()}
          </Button>
          <Button
            variant="ghost"
            disabled={remove.isPending}
            onClick={() => {
              setConfirming(false)
            }}
          >
            {m.servers_cancel()}
          </Button>
        </div>
      ) : (
        <Button
          variant="outline"
          onClick={() => {
            setConfirming(true)
          }}
        >
          {m.servers_delete()}
        </Button>
      )}
    </section>
  )
}

const ServerPage = (): JSX.Element => {
  const { serverId } = Route.useParams()
  const navigate = useNavigate()
  const { data: server } = useSuspenseQuery(serverQueryOptions(serverId))
  const update = useUpdateServer(serverId)
  const canUpdate = useCan({ server: ['update'] })
  const canDelete = useCan({ server: ['delete'] })

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-foreground">
        {canUpdate ? m.servers_edit_title() : m.servers_view_title()}
      </h1>
      <ServerForm
        server={server}
        readOnly={!canUpdate}
        pending={update.isPending}
        error={update.error}
        onSubmit={(body) => {
          update.mutate(body, {
            onSuccess: (): void => {
              toast.success(m.servers_saved())
              void navigate({ to: '/servers' })
            },
          })
        }}
      />
      {canDelete && <DeleteServer id={serverId} />}
    </div>
  )
}

export const Route = createFileRoute('/_app/servers/$serverId')({
  loader: async ({ context, params }) => {
    try {
      await context.queryClient.ensureQueryData(
        serverQueryOptions(params.serverId)
      )
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 404) {
        throw notFound()
      }
      throw error
    }
  },
  component: ServerPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.servers_edit_title()) }] }
  },
})
