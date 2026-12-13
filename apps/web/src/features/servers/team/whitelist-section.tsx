import { IconTrash, IconUserPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { Button } from '@/components/ui/button'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Menu } from '@/components/ui/menu'
import { SectionHeading } from '@/components/ui/section-heading'
import { KEBAB, TABLE, TD, TH, TR } from '@/components/ui/table'
import { useServerCan } from '@/features/auth/permissions'
import { isSteamId } from '@/lib/steam-id'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { DialogBody } from '../overview/dialog-body'
import { playerNamesQueryOptions } from '../players/queries'
import { PlayerCell } from './player-cell'
import {
  useAddToWhitelist,
  useRemoveFromWhitelist,
  whitelistQueryOptions,
} from './queries'

interface FormProps {
  serverId: string
  onClose: () => void
}

const WhitelistForm = ({ serverId, onClose }: FormProps): JSX.Element => {
  const add = useAddToWhitelist(serverId)
  const form = useAppForm({
    defaultValues: { steamId: '' },
    onSubmit: ({ value }): void => {
      add.mutate(value.steamId.trim(), {
        onSuccess: (): void => {
          toast.success(m.team_whitelist_added())
          onClose()
        },
      })
    },
  })

  return (
    <form.AppForm>
      <form.Form className="space-y-4" noValidate>
        <DialogBody
          error={add.error}
          pending={add.isPending}
          submitLabel={m.team_whitelist_add()}
          onCancel={onClose}
        >
          <form.AppField
            name="steamId"
            validators={{
              onChange: ({ value }) => {
                return isSteamId(value.trim())
                  ? undefined
                  : m.team_error_steamid()
              },
            }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="whitelist-steamid"
                  label={m.team_field_steamid()}
                  inputClassName="bg-ground font-mono"
                  autoFocus
                  autoComplete="off"
                  inputMode="numeric"
                  maxLength={17}
                />
              )
            }}
          </form.AppField>
        </DialogBody>
      </form.Form>
    </form.AppForm>
  )
}

interface Props {
  serverId: string
  connected: boolean
}

export const WhitelistSection = ({
  serverId,
  connected,
}: Props): JSX.Element => {
  const { data: whitelist, isPending } = useQuery(
    whitelistQueryOptions(serverId, connected)
  )
  const { data: names } = useQuery(playerNamesQueryOptions(serverId))
  const canManage = useServerCan(serverId, { server: ['manage'] })
  const remove = useRemoveFromWhitelist(serverId)
  const [dialog, setDialog] = useState<
    { kind: 'add' } | { kind: 'remove'; steamId: string } | null
  >(null)
  const close = (): void => {
    setDialog(null)
  }
  const removing = dialog?.kind === 'remove' ? dialog.steamId : null

  let body: JSX.Element | null = null
  if (connected && whitelist) {
    body =
      whitelist.length === 0 ? (
        <EmptyState>{m.team_whitelist_empty()}</EmptyState>
      ) : (
        <table
          aria-label={m.team_whitelist_title()}
          className={cn(TABLE, 'mt-1 table-fixed')}
        >
          <thead>
            <tr>
              <th scope="col" className={TH}>
                {m.logs_column_player()}
              </th>
              {canManage && (
                <th scope="col" className={cn(TH, KEBAB)}>
                  <span className="sr-only">{m.ui_actions()}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {whitelist.map((steamId) => {
              return (
                <tr key={steamId} className={TR}>
                  <td className={TD}>
                    <PlayerCell serverId={serverId} steamId={steamId} />
                  </td>
                  {canManage && (
                    <td className={cn(TD, KEBAB)}>
                      <Menu
                        label={m.team_row_actions({ name: steamId })}
                        items={[
                          {
                            label: m.team_action_remove(),
                            icon: IconTrash,
                            danger: true,
                            onSelect: () => {
                              remove.reset()
                              setDialog({ kind: 'remove', steamId })
                            },
                          },
                        ]}
                      />
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      )
  } else if (connected && isPending) {
    body = <EmptyState>{m.common_loading()}</EmptyState>
  }

  return (
    <section aria-labelledby="team-whitelist">
      <SectionHeading
        id="team-whitelist"
        title={m.team_whitelist_title()}
        count={whitelist?.length}
      >
        {canManage && (
          <Button
            variant="ghost"
            size="sm"
            disabled={!connected}
            onClick={() => {
              setDialog({ kind: 'add' })
            }}
          >
            <IconUserPlus aria-hidden="true" />
            {m.team_whitelist_add()}
          </Button>
        )}
      </SectionHeading>
      {body}
      <Dialog
        open={dialog?.kind === 'add'}
        onClose={close}
        title={m.team_whitelist_add_title()}
        description={m.team_whitelist_description()}
      >
        <WhitelistForm serverId={serverId} onClose={close} />
      </Dialog>
      <ConfirmDialog
        open={removing !== null}
        onClose={close}
        title={m.team_whitelist_remove_title({
          name: removing ? (names?.get(removing) ?? removing) : '',
        })}
        description={m.team_whitelist_remove_description()}
        confirmLabel={m.team_action_remove()}
        pendingLabel={m.team_removing()}
        pending={remove.isPending}
        error={remove.error}
        onConfirm={() => {
          if (!removing) return
          remove.mutate(removing, {
            onSuccess: (): void => {
              toast.success(m.team_whitelist_removed())
              close()
            },
          })
        }}
      />
    </section>
  )
}
