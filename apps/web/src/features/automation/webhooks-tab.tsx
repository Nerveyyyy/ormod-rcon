import { IconPencil, IconPlus, IconSend, IconTrash } from '@tabler/icons-react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { PagedColumn } from '@/components/data-table/paged-table'
import { PagedTable } from '@/components/data-table/paged-table'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import type { MenuItem } from '@/components/ui/menu'
import { Menu } from '@/components/ui/menu'
import { DROP, KEBAB } from '@/components/ui/table'
import { Toggle } from '@/components/ui/toggle'
import { useCan } from '@/features/auth/permissions'
import { allServersQueryOptions } from '@/features/servers/queries'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import type { Webhook } from './queries'
import {
  useDeleteWebhook,
  useTestWebhook,
  useUpdateWebhook,
  webhooksQueryOptions,
} from './queries'
import { ServersCell } from './server-picker'
import { WebhookDialog } from './webhook-form'
import { kindLabel } from './webhook-model'

const EnabledToggle = ({
  webhook,
  disabled,
}: {
  webhook: Webhook
  disabled: boolean
}): JSX.Element => {
  const update = useUpdateWebhook(webhook.id)
  return (
    <Toggle
      checked={webhook.enabled}
      disabled={disabled || update.isPending}
      aria-label={m.automation_enabled_label({ name: webhook.name })}
      onChange={(enabled) => {
        update.mutate(
          { enabled },
          {
            onError: (error): void => {
              toast.error(errorMessage(error))
            },
          }
        )
      }}
    />
  )
}

export const WebhooksTab = (): JSX.Element => {
  const query = useInfiniteQuery(webhooksQueryOptions(true))
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  const canCreate = useCan({ webhook: ['create'] })
  const canUpdate = useCan({ webhook: ['update'] })
  const canDelete = useCan({ webhook: ['delete'] })
  const test = useTestWebhook()
  const remove = useDeleteWebhook()
  const [dialog, setDialog] = useState<Webhook | 'new' | null>(null)
  const [removing, setRemoving] = useState<Webhook | null>(null)

  const items = (webhook: Webhook): MenuItem[] => {
    const list: MenuItem[] = []
    if (canUpdate) {
      list.push(
        {
          label: m.automation_action_edit(),
          icon: IconPencil,
          onSelect: () => {
            setDialog(webhook)
          },
        },
        {
          label: m.automation_webhook_test(),
          icon: IconSend,
          onSelect: () => {
            test.mutate(webhook.id, {
              onSuccess: (): void => {
                toast.success(m.automation_webhook_test_sent())
              },
              onError: (error): void => {
                toast.error(errorMessage(error))
              },
            })
          },
        }
      )
    }
    if (canDelete) {
      list.push({
        label: m.automation_action_delete(),
        icon: IconTrash,
        danger: true,
        onSelect: () => {
          remove.reset()
          setRemoving(webhook)
        },
      })
    }
    return list
  }

  const columns: PagedColumn<Webhook>[] = [
    {
      id: 'name',
      header: m.common_name(),
      className: 'break-words',
      cell: (row) => {
        return <span className="font-medium">{row.name}</span>
      },
    },
    {
      id: 'kind',
      header: m.automation_webhook_kind(),
      cell: (row) => {
        return <span className="text-muted">{kindLabel(row.kind)}</span>
      },
    },
    {
      id: 'servers',
      header: m.automation_servers(),
      className: DROP,
      cell: (row) => {
        return (
          <span className="text-muted">
            <ServersCell serverIds={row.serverIds} servers={servers} />
          </span>
        )
      },
    },
    {
      id: 'enabled',
      header: m.automation_enabled(),
      className: 'w-20',
      cell: (row) => {
        return <EnabledToggle webhook={row} disabled={!canUpdate} />
      },
    },
    {
      id: 'actions',
      header: '',
      className: KEBAB,
      cell: (row) => {
        const list = items(row)
        return list.length > 0 ? (
          <Menu
            label={m.automation_row_actions({ name: row.name })}
            items={list}
          />
        ) : null
      },
    },
  ]

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-4">
        <p className="max-w-2xl text-sm text-muted">
          {m.automation_webhooks_intro()}
        </p>
        {canCreate && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setDialog('new')
            }}
          >
            <IconPlus aria-hidden="true" />
            {m.automation_webhook_new()}
          </Button>
        )}
      </div>
      <PagedTable
        label={m.automation_tab_webhooks()}
        columns={columns}
        query={query}
        emptyMessage={m.automation_webhooks_empty()}
      />
      <WebhookDialog
        target={dialog}
        onClose={() => {
          setDialog(null)
        }}
      />
      <ConfirmDialog
        open={removing !== null}
        onClose={() => {
          setRemoving(null)
        }}
        title={m.automation_webhook_delete_title({
          name: removing?.name ?? '',
        })}
        description={m.automation_webhook_delete_description()}
        confirmLabel={m.automation_action_delete()}
        pendingLabel={m.automation_deleting()}
        pending={remove.isPending}
        error={remove.error}
        confirmText={removing?.name}
        danger
        onConfirm={() => {
          if (!removing) return
          remove.mutate(removing.id, {
            onSuccess: (): void => {
              toast.success(m.automation_webhook_deleted())
              setRemoving(null)
            },
          })
        }}
      />
    </div>
  )
}
