import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { useCan } from '@/features/auth/permissions'
import {
  DialogBody,
  requiredText,
} from '@/features/servers/overview/dialog-body'
import { weatherLabel } from '@/features/servers/overview/server-dialogs'
import { allServersQueryOptions } from '@/features/servers/queries'
import { isSteamId } from '@/lib/steam-id'
import { m } from '@/paraglide/messages.js'
import type {
  Schedule,
  ScheduleAction,
  ScheduleBody,
  SchedulePatch,
} from './queries'
import { useCreateSchedule, useUpdateSchedule } from './queries'
import type { ScheduleValues, Timing } from './schedule-model'
import {
  ACTION_NEEDS,
  ACTIONS,
  actionLabel,
  cronWords,
  emptyValues,
  jobFromValues,
  PERMISSION_LABEL,
  PERMISSIONS,
  timeZones,
  timingFromValues,
  toValues,
  WEATHERS,
} from './schedule-model'
import { ServerPicker } from './server-picker'

const CRON_EXAMPLES = [
  '*/15 * * * *',
  '0 */6 * * *',
  '0 6 * * *',
  '30 18 * * 1-5',
  '0 4 1 * *',
]

const steamIdCheck = ({ value }: { value: string }): string | undefined => {
  return isSteamId(value.trim()) ? undefined : m.team_error_steamid()
}

const whole = (min: number) => {
  return ({ value }: { value: string }): string | undefined => {
    return /^\d+$/.test(value) && Number(value) >= min
      ? undefined
      : m.automation_error_number_min({ min })
  }
}

const useScheduleForm = (
  defaultValues: ScheduleValues,
  onSubmit: (value: ScheduleValues) => void
) => {
  return useAppForm({
    defaultValues,
    onSubmit: ({ value }): void => {
      onSubmit(value)
    },
  })
}

type Form = ReturnType<typeof useScheduleForm>

interface FormProps {
  schedule?: Schedule
  onClose: () => void
}

const ScheduleForm = ({ schedule, onClose }: FormProps): JSX.Element => {
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  const canOperate = useCan({ server: ['operate'] })
  const canManage = useCan({ server: ['manage'] })
  const canShutdown = useCan({ server: ['shutdown'] })
  const create = useCreateSchedule()
  const update = useUpdateSchedule(schedule?.id ?? '')
  const mutation = schedule ? update : create
  // a shutdown schedule waits here for the typed confirmation
  const [confirming, setConfirming] = useState<ScheduleValues | null>(null)

  const allowed = (action: ScheduleAction): boolean => {
    const need = ACTION_NEEDS[action]
    if (need === 'operate') return canOperate
    if (need === 'manage') return canManage
    return canShutdown
  }
  const actions = ACTIONS.filter((action) => {
    return allowed(action) || action === schedule?.action
  })

  const save = (value: ScheduleValues): void => {
    const body = {
      name: value.name.trim(),
      enabled: value.enabled,
      serverIds: value.scope === 'servers' ? value.serverIds : [],
      ...jobFromValues(value),
      ...timingFromValues(value),
    }
    const onSuccess = (): void => {
      toast.success(m.automation_schedule_saved())
      setConfirming(null)
      onClose()
    }
    // the api checks the timing union
    if (schedule) update.mutate(body as SchedulePatch, { onSuccess })
    else create.mutate(body as ScheduleBody, { onSuccess })
  }

  const form = useScheduleForm(
    schedule ? toValues(schedule) : emptyValues(),
    (value) => {
      if (value.action === 'shutdown') setConfirming(value)
      else save(value)
    }
  )

  return (
    <form.AppForm>
      <form.Form className="space-y-4" noValidate>
        <DialogBody
          error={mutation.error}
          pending={mutation.isPending}
          submitLabel={m.automation_save()}
          onCancel={onClose}
        >
          <form.AppField
            name="name"
            validators={{
              onChange: requiredText(100, m.automation_error_name()),
            }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="schedule-name"
                  label={m.common_name()}
                  inputClassName="bg-ground"
                  autoFocus
                  autoComplete="off"
                  maxLength={100}
                />
              )
            }}
          </form.AppField>

          <form.Subscribe
            selector={(state) => {
              return state.values.scope
            }}
          >
            {(scope) => {
              return (
                <form.AppField
                  name="serverIds"
                  validators={{
                    onSubmit: ({ value, fieldApi }) => {
                      return fieldApi.form.getFieldValue('scope') ===
                        'servers' && value.length === 0
                        ? m.automation_servers_error()
                        : undefined
                    },
                  }}
                >
                  {(field) => {
                    const first = field.state.meta.errors[0]
                    return (
                      <ServerPicker
                        servers={servers}
                        scope={scope}
                        serverIds={field.state.value}
                        error={typeof first === 'string' ? first : undefined}
                        onScope={(next) => {
                          form.setFieldValue('scope', next)
                        }}
                        onServerIds={field.handleChange}
                      />
                    )
                  }}
                </form.AppField>
              )
            }}
          </form.Subscribe>

          <form.AppField name="action">
            {(field) => {
              return (
                <div className="space-y-1.5">
                  <field.SelectField
                    id="schedule-action"
                    label={m.automation_action()}
                    className={
                      field.state.value === 'shutdown'
                        ? 'bg-ground text-bad'
                        : 'bg-ground'
                    }
                    options={actions.map((action) => {
                      return { value: action, label: actionLabel(action) }
                    })}
                  />
                  {field.state.value === 'shutdown' && (
                    <p className="text-sm text-bad">
                      {m.automation_shutdown_warning()}
                    </p>
                  )}
                </div>
              )
            }}
          </form.AppField>

          <form.Subscribe
            selector={(state) => {
              return state.values.action
            }}
          >
            {(action) => {
              return <ActionFields form={form} action={action} />
            }}
          </form.Subscribe>

          <form.AppField name="timing">
            {(field) => {
              return (
                <field.SelectField
                  id="schedule-timing"
                  label={m.automation_timing()}
                  className="bg-ground"
                  options={[
                    { value: 'every', label: m.automation_timing_every() },
                    { value: 'cron', label: m.automation_timing_cron() },
                    { value: 'once', label: m.automation_timing_once() },
                  ]}
                />
              )
            }}
          </form.AppField>
          <form.Subscribe
            selector={(state) => {
              return state.values.timing
            }}
          >
            {(timing) => {
              return <TimingFields form={form} timing={timing as Timing} />
            }}
          </form.Subscribe>

          <form.AppField name="enabled">
            {(field) => {
              return (
                <field.CheckboxField
                  id="schedule-enabled"
                  label={m.automation_schedule_enabled()}
                />
              )
            }}
          </form.AppField>
        </DialogBody>
      </form.Form>
      <ConfirmDialog
        open={confirming !== null}
        onClose={() => {
          setConfirming(null)
        }}
        title={m.automation_shutdown_confirm_title()}
        description={m.automation_shutdown_confirm_description()}
        confirmLabel={m.automation_save()}
        pendingLabel={m.ui_saving()}
        pending={mutation.isPending}
        error={mutation.error}
        confirmText={confirming?.name.trim()}
        danger
        onConfirm={() => {
          if (confirming) save(confirming)
        }}
      />
    </form.AppForm>
  )
}

const ActionFields = ({
  form,
  action,
}: {
  form: Form
  action: ScheduleAction
}): JSX.Element | null => {
  const message = (
    <form.AppField
      name="message"
      validators={{ onChange: requiredText(500, m.automation_error_message()) }}
    >
      {(field) => {
        return (
          <field.TextField
            id="schedule-message"
            label={m.automation_field_message()}
            inputClassName="bg-ground"
            autoComplete="off"
            maxLength={500}
          />
        )
      }}
    </form.AppField>
  )
  const player = (
    <form.AppField name="steamId" validators={{ onChange: steamIdCheck }}>
      {(field) => {
        return (
          <field.TextField
            id="schedule-steamid"
            label={m.team_field_steamid()}
            inputClassName="bg-ground font-mono"
            autoComplete="off"
            inputMode="numeric"
            maxLength={17}
          />
        )
      }}
    </form.AppField>
  )

  switch (action) {
    case 'announce':
      return message
    case 'set_time':
      return (
        <form.AppField
          name="time"
          validators={{
            onChange: ({ value }) => {
              return /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
                ? undefined
                : m.overview_error_time()
            },
          }}
        >
          {(field) => {
            return (
              <field.TextField
                id="schedule-time"
                label={m.overview_field_time()}
                hint={m.automation_field_time_hint()}
                type="time"
                inputClassName="bg-ground"
              />
            )
          }}
        </form.AppField>
      )
    case 'set_weather':
      return (
        <form.AppField name="weather">
          {(field) => {
            return (
              <field.SelectField
                id="schedule-weather"
                label={m.overview_field_weather()}
                className="bg-ground"
                options={WEATHERS.map((weather) => {
                  return { value: weather, label: weatherLabel(weather) }
                })}
              />
            )
          }}
        </form.AppField>
      )
    case 'update_settings':
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <form.AppField
            name="setting"
            validators={{
              onChange: requiredText(100, m.automation_error_setting()),
            }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="schedule-setting"
                  label={m.automation_field_setting()}
                  inputClassName="bg-ground font-mono"
                  autoComplete="off"
                  maxLength={100}
                />
              )
            }}
          </form.AppField>
          <form.AppField
            name="value"
            validators={{
              onChange: ({ value }) => {
                return value.trim() === ''
                  ? m.automation_error_value()
                  : undefined
              },
            }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="schedule-value"
                  label={m.automation_field_value()}
                  hint={m.automation_field_value_hint()}
                  inputClassName="bg-ground"
                  autoComplete="off"
                />
              )
            }}
          </form.AppField>
        </div>
      )
    case 'message_player':
      return (
        <>
          {player}
          {message}
        </>
      )
    case 'kick_player':
      return (
        <>
          {player}
          <form.AppField name="reason">
            {(field) => {
              return (
                <field.TextField
                  id="schedule-reason"
                  label={m.automation_field_reason()}
                  inputClassName="bg-ground"
                  autoComplete="off"
                  maxLength={500}
                />
              )
            }}
          </form.AppField>
        </>
      )
    case 'teleport_player':
      return (
        <>
          {player}
          <form.AppField
            name="to"
            validators={{
              onChange: ({ value, fieldApi }) => {
                if (!isSteamId(value.trim())) return m.team_error_steamid()
                return value.trim() === fieldApi.form.getFieldValue('steamId')
                  ? m.automation_error_teleport_same()
                  : undefined
              },
            }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="schedule-to"
                  label={m.automation_field_teleport_to()}
                  hint={m.automation_field_teleport_to_hint()}
                  inputClassName="bg-ground font-mono"
                  autoComplete="off"
                  inputMode="numeric"
                  maxLength={17}
                />
              )
            }}
          </form.AppField>
        </>
      )
    case 'set_admin':
      return (
        <>
          {player}
          <form.AppField name="permission">
            {(field) => {
              return (
                <field.SelectField
                  id="schedule-permission"
                  label={m.team_field_permission()}
                  className="bg-ground"
                  options={PERMISSIONS.map((permission) => {
                    return {
                      value: permission,
                      label: PERMISSION_LABEL[permission](),
                    }
                  })}
                />
              )
            }}
          </form.AppField>
        </>
      )
    case 'add_to_whitelist':
    case 'remove_from_whitelist':
    case 'remove_admin':
      return player
    default:
      return null
  }
}

const TimingFields = ({
  form,
  timing,
}: {
  form: Form
  timing: Timing
}): JSX.Element => {
  if (timing === 'once') {
    return (
      <form.AppField
        name="runAt"
        validators={{
          onChange: ({ value }) => {
            const time = Date.parse(value)
            return Number.isNaN(time) || time <= Date.now()
              ? m.automation_error_future()
              : undefined
          },
        }}
      >
        {(field) => {
          return (
            <field.TextField
              id="schedule-run-at"
              label={m.automation_field_run_at()}
              type="datetime-local"
              inputClassName="bg-ground"
            />
          )
        }}
      </form.AppField>
    )
  }
  if (timing === 'every') {
    return (
      <div className="grid grid-cols-2 gap-4">
        <form.AppField name="everyAmount" validators={{ onChange: whole(1) }}>
          {(field) => {
            return (
              <field.TextField
                id="schedule-every"
                label={m.automation_field_every()}
                type="number"
                inputMode="numeric"
                min={1}
                inputClassName="bg-ground"
              />
            )
          }}
        </form.AppField>
        <form.AppField name="everyUnit">
          {(field) => {
            return (
              <field.SelectField
                id="schedule-every-unit"
                label={m.automation_field_unit()}
                className="bg-ground"
                options={[
                  { value: 'minutes', label: m.automation_unit_minutes() },
                  { value: 'hours', label: m.automation_unit_hours() },
                ]}
              />
            )
          }}
        </form.AppField>
      </div>
    )
  }
  return (
    <>
      <form.AppField
        name="pattern"
        validators={{
          onChange: requiredText(100, m.automation_error_pattern()),
        }}
      >
        {(field) => {
          return (
            <field.TextField
              id="schedule-pattern"
              label={m.automation_field_pattern()}
              hint={m.automation_field_pattern_hint()}
              inputClassName="bg-ground font-mono"
              autoComplete="off"
              spellCheck={false}
              maxLength={100}
            />
          )
        }}
      </form.AppField>
      <form.Subscribe
        selector={(state) => {
          return state.values.pattern
        }}
      >
        {(pattern) => {
          const words = cronWords(pattern)
          return (
            <div className="space-y-1.5 text-sm">
              {words && (
                <p className="text-fg">{m.automation_cron_reads({ words })}</p>
              )}
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted">
                {CRON_EXAMPLES.map((example) => {
                  return (
                    <button
                      key={example}
                      type="button"
                      title={cronWords(example) ?? undefined}
                      className="rounded-md border border-line-2 px-2 py-0.5 font-mono text-[13px] hover:text-fg"
                      onClick={() => {
                        form.setFieldValue('pattern', example)
                      }}
                    >
                      {example}
                    </button>
                  )
                })}
              </p>
            </div>
          )
        }}
      </form.Subscribe>
      <form.AppField name="tz">
        {(field) => {
          return (
            <field.SelectField
              id="schedule-tz"
              label={m.automation_field_tz()}
              className="bg-ground"
              options={[
                { value: '', label: m.automation_tz_server() },
                ...timeZones().map((zone) => {
                  return { value: zone, label: zone }
                }),
              ]}
            />
          )
        }}
      </form.AppField>
    </>
  )
}

interface Props {
  // a schedule to edit, 'new' to create, null while closed
  target: Schedule | 'new' | null
  onClose: () => void
}

export const ScheduleDialog = ({ target, onClose }: Props): JSX.Element => {
  const editing = target !== null && target !== 'new'
  return (
    <Dialog
      open={target !== null}
      onClose={onClose}
      wide
      title={
        editing ? m.automation_schedule_edit() : m.automation_schedule_new()
      }
      description={m.automation_schedule_description()}
    >
      <ScheduleForm schedule={editing ? target : undefined} onClose={onClose} />
    </Dialog>
  )
}
