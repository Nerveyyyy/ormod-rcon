import { IconPencil, IconPlus, IconTrash } from '@tabler/icons-react'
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
import { When } from '@/components/ui/when'
import { useCan } from '@/features/auth/permissions'
import { allServersQueryOptions } from '@/features/servers/queries'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import type { Schedule } from './queries'
import {
  schedulesQueryOptions,
  useDeleteSchedule,
  useUpdateSchedule,
} from './queries'
import { ScheduleDialog } from './schedule-form'
import { jobWords, timingWords } from './schedule-model'
import { ServersCell } from './server-picker'

const EnabledToggle = ({
  schedule,
  disabled,
}: {
  schedule: Schedule
  disabled: boolean
}): JSX.Element => {
  const update = useUpdateSchedule(schedule.id)
  return (
    <Toggle
      checked={schedule.enabled}
      disabled={disabled || update.isPending}
      aria-label={m.automation_enabled_label({ name: schedule.name })}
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

const NextRun = ({ schedule }: { schedule: Schedule }): JSX.Element => {
  if (schedule.nextRunAt) {
    return <When iso={schedule.nextRunAt} className="whitespace-normal" />
  }
  return (
    <span className="text-dim">
      {schedule.enabled ? m.automation_next_done() : m.automation_next_off()}
    </span>
  )
}

export const SchedulesTab = (): JSX.Element => {
  const query = useInfiniteQuery(schedulesQueryOptions)
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  const canCreate = useCan({ schedule: ['create'] })
  const canUpdate = useCan({ schedule: ['update'] })
  const canDelete = useCan({ schedule: ['delete'] })
  const remove = useDeleteSchedule()
  const [dialog, setDialog] = useState<Schedule | 'new' | null>(null)
  const [removing, setRemoving] = useState<Schedule | null>(null)

  const items = (schedule: Schedule): MenuItem[] => {
    const list: MenuItem[] = []
    if (canUpdate) {
      list.push({
        label: m.automation_action_edit(),
        icon: IconPencil,
        onSelect: () => {
          setDialog(schedule)
        },
      })
    }
    if (canDelete) {
      list.push({
        label: m.automation_action_delete(),
        icon: IconTrash,
        danger: true,
        onSelect: () => {
          remove.reset()
          setRemoving(schedule)
        },
      })
    }
    return list
  }

  const columns: PagedColumn<Schedule>[] = [
    {
      id: 'name',
      header: m.common_name(),
      className: 'break-words',
      cell: (row) => {
        return (
          <>
            <span className="font-medium">{row.name}</span>
            <span className="mt-0.5 block text-[13px] text-muted nav:hidden">
              {jobWords(row)}
              <br />
              {timingWords(row)}
            </span>
          </>
        )
      },
    },
    {
      id: 'job',
      header: m.automation_action(),
      className: `${DROP} break-words`,
      cell: (row) => {
        return jobWords(row)
      },
    },
    {
      id: 'timing',
      header: m.automation_timing(),
      className: `${DROP} break-words`,
      cell: (row) => {
        return <span className="text-muted">{timingWords(row)}</span>
      },
    },
    {
      id: 'next',
      header: m.automation_next_run(),
      className: `${DROP} w-56`,
      cell: (row) => {
        return <NextRun schedule={row} />
      },
    },
    {
      id: 'servers',
      header: m.automation_servers(),
      className: `${DROP} w-32`,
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
        return <EnabledToggle schedule={row} disabled={!canUpdate} />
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
          {m.automation_schedules_intro()}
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
            {m.automation_schedule_new()}
          </Button>
        )}
      </div>
      <PagedTable
        label={m.automation_tab_schedules()}
        columns={columns}
        query={query}
        emptyMessage={m.automation_schedules_empty()}
      />
      <ScheduleDialog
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
        title={m.automation_schedule_delete_title({
          name: removing?.name ?? '',
        })}
        description={m.automation_schedule_delete_description()}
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
              toast.success(m.automation_schedule_deleted())
              setRemoving(null)
            },
          })
        }}
      />
    </div>
  )
}
