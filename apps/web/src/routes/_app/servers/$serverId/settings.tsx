import { IconTrash } from '@tabler/icons-react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Menu } from '@/components/ui/menu'
import { Tabs, tabId } from '@/components/ui/tabs'
import { TitleStrip } from '@/components/ui/title-strip'
import { useCan } from '@/features/auth/permissions'
import { serverCrumbs } from '@/features/servers/crumbs'
import {
  serverQueryOptions,
  useDeleteServer,
  useUpdateServer,
} from '@/features/servers/queries'
import { ServerForm } from '@/features/servers/server-form'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const TABS = ['connection'] as const

const ServerSettingsPage = (): JSX.Element => {
  const { serverId } = Route.useParams()
  const { tab } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: server } = useSuspenseQuery(serverQueryOptions(serverId))
  const update = useUpdateServer(serverId)
  const remove = useDeleteServer(serverId)
  const canUpdate = useCan({ server: ['update'] })
  const canDelete = useCan({ server: ['delete'] })
  const [deleting, setDeleting] = useState(false)

  return (
    <>
      <TitleStrip
        title={m.nav_server_settings()}
        crumbs={serverCrumbs(serverId, m.nav_server_settings())}
        actions={
          canDelete && (
            <Menu
              label={m.ui_more_actions()}
              items={[
                {
                  label: m.servers_delete(),
                  icon: IconTrash,
                  danger: true,
                  onSelect: () => {
                    setDeleting(true)
                  },
                },
              ]}
            />
          )
        }
      />
      <div className="px-5 pt-2 pb-12 nav:px-10">
        <Tabs
          label={m.nav_server_settings()}
          tabs={[{ id: 'connection', label: m.servers_tab_connection() }]}
          value={tab}
          onChange={(next) => {
            void navigate({ search: { tab: next }, replace: true })
          }}
        />
        <div
          role="tabpanel"
          aria-labelledby={tabId(tab)}
          className="max-w-xl pt-6"
        >
          <ServerForm
            server={server}
            readOnly={!canUpdate}
            pending={update.isPending}
            error={update.error}
            onSubmit={(body) => {
              update.mutate(body, {
                onSuccess: (): void => {
                  toast.success(m.servers_saved())
                },
              })
            }}
          />
        </div>
      </div>
      <ConfirmDialog
        open={deleting}
        onClose={() => {
          setDeleting(false)
          remove.reset()
        }}
        title={m.servers_delete_title({ name: server.name })}
        description={m.servers_delete_description()}
        confirmText={server.name}
        confirmLabel={m.servers_delete()}
        pendingLabel={m.servers_deleting()}
        pending={remove.isPending}
        error={remove.error}
        danger
        onConfirm={() => {
          remove.mutate(undefined, {
            onSuccess: (): void => {
              toast.success(m.servers_deleted())
              void navigate({ to: '/' })
            },
          })
        }}
      />
    </>
  )
}

export const Route = createFileRoute('/_app/servers/$serverId/settings')({
  validateSearch: z.object({
    tab: z.enum(TABS).default('connection').catch('connection'),
  }),
  component: ServerSettingsPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_server_settings()) }] }
  },
})
