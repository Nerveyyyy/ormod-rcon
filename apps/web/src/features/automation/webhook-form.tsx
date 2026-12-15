import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { Dialog } from '@/components/ui/dialog'
import { flagLabel } from '@/features/players/flags'
import {
  DialogBody,
  requiredText,
} from '@/features/servers/overview/dialog-body'
import { allServersQueryOptions } from '@/features/servers/queries'
import { m } from '@/paraglide/messages.js'
import type { Webhook, WebhookKind } from './queries'
import { useCreateWebhook, useUpdateWebhook } from './queries'
import { ServerPicker } from './server-picker'
import type { WebhookValues } from './webhook-model'
import {
  emptyValues,
  FLAGS,
  isDiscordWebhook,
  KINDS,
  kindFromValues,
  kindLabel,
  toValues,
} from './webhook-model'

const whole = (min: number, max: number) => {
  return ({ value }: { value: string }): string | undefined => {
    const number = Number(value)
    return /^\d+$/.test(value) && number >= min && number <= max
      ? undefined
      : m.communitysettings_error_range({ min, max })
  }
}

const useWebhookForm = (
  defaultValues: WebhookValues,
  onSubmit: (value: WebhookValues) => void
) => {
  return useAppForm({
    defaultValues,
    onSubmit: ({ value }): void => {
      onSubmit(value)
    },
  })
}

type Form = ReturnType<typeof useWebhookForm>

interface FormProps {
  // the webhook being edited, left out when creating one
  webhook?: Webhook
  onClose: () => void
}

const WebhookForm = ({ webhook, onClose }: FormProps): JSX.Element => {
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  const create = useCreateWebhook()
  const update = useUpdateWebhook(webhook?.id ?? '')
  const mutation = webhook ? update : create

  const form = useWebhookForm(
    webhook ? toValues(webhook) : emptyValues(),
    (value) => {
      const common = {
        name: value.name.trim(),
        enabled: value.enabled,
        serverIds: value.scope === 'servers' ? value.serverIds : [],
        ...kindFromValues(value),
      }
      const url = value.url.trim()
      const done = (): void => {
        toast.success(m.automation_webhook_saved())
        onClose()
      }
      if (webhook) {
        update.mutate(url ? { ...common, url } : common, { onSuccess: done })
      } else {
        create.mutate({ ...common, url }, { onSuccess: done })
      }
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
                  id="webhook-name"
                  label={m.common_name()}
                  inputClassName="bg-ground"
                  autoFocus
                  autoComplete="off"
                  maxLength={100}
                />
              )
            }}
          </form.AppField>
          <form.AppField
            name="url"
            validators={{
              onChange: ({ value }) => {
                const url = value.trim()
                if (url === '') {
                  return webhook ? undefined : m.automation_error_url()
                }
                return isDiscordWebhook(url)
                  ? undefined
                  : m.automation_error_url()
              },
            }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="webhook-url"
                  label={m.automation_webhook_url()}
                  hint={
                    webhook
                      ? m.automation_webhook_url_saved()
                      : m.automation_webhook_url_hint()
                  }
                  placeholder={
                    webhook ? m.automation_webhook_url_saved_placeholder() : ''
                  }
                  inputClassName="bg-ground font-mono"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={512}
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

          <form.AppField name="kind">
            {(field) => {
              return (
                <field.SelectField
                  id="webhook-kind"
                  label={m.automation_webhook_kind()}
                  className="bg-ground"
                  options={KINDS.map((kind) => {
                    return { value: kind, label: kindLabel(kind) }
                  })}
                />
              )
            }}
          </form.AppField>

          <form.Subscribe
            selector={(state) => {
              return state.values.kind
            }}
          >
            {(kind) => {
              return <KindFields form={form} kind={kind as WebhookKind} />
            }}
          </form.Subscribe>

          <form.AppField name="enabled">
            {(field) => {
              return (
                <field.CheckboxField
                  id="webhook-enabled"
                  label={m.automation_webhook_enabled()}
                />
              )
            }}
          </form.AppField>
        </DialogBody>
      </form.Form>
    </form.AppForm>
  )
}

interface KindFieldsProps {
  form: Form
  kind: WebhookKind
}

const KindFields = ({ form, kind }: KindFieldsProps): JSX.Element | null => {
  switch (kind) {
    case 'chat':
      return (
        <form.AppField name="keywords">
          {(field) => {
            return (
              <field.TagsField
                id="webhook-keywords"
                label={m.automation_opt_keywords()}
                hint={m.automation_opt_keywords_hint()}
                placeholder={m.automation_opt_keywords_placeholder()}
                maxLength={50}
                maxItems={20}
              />
            )
          }}
        </form.AppField>
      )
    case 'command':
      return (
        <form.AppField name="commands">
          {(field) => {
            return (
              <field.TagsField
                id="webhook-commands"
                label={m.automation_opt_commands()}
                hint={m.automation_opt_commands_hint()}
                placeholder={m.automation_opt_commands_placeholder()}
                maxLength={50}
                maxItems={50}
              />
            )
          }}
        </form.AppField>
      )
    case 'death':
      return (
        <>
          <form.AppField
            name="minDistance"
            validators={{
              onChange: ({ value }) => {
                return value.trim() === '' ||
                  (Number.isFinite(Number(value)) && Number(value) >= 0)
                  ? undefined
                  : m.automation_error_number_min({ min: 0 })
              },
            }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="webhook-min-distance"
                  label={m.automation_opt_min_distance()}
                  hint={m.automation_opt_min_distance_hint()}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  inputClassName="bg-ground"
                />
              )
            }}
          </form.AppField>
          <form.AppField name="headshotOnly">
            {(field) => {
              return (
                <field.CheckboxField
                  id="webhook-headshot"
                  label={m.automation_opt_headshot_only()}
                />
              )
            }}
          </form.AppField>
        </>
      )
    case 'anticheat':
      return (
        <form.AppField name="violations">
          {(field) => {
            return (
              <field.TagsField
                id="webhook-violations"
                label={m.automation_opt_violations()}
                hint={m.automation_opt_violations_hint()}
                placeholder={m.automation_opt_violations_placeholder()}
                maxItems={50}
              />
            )
          }}
        </form.AppField>
      )
    case 'anticheat_burst':
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <form.AppField name="count" validators={{ onChange: whole(2, 1000) }}>
            {(field) => {
              return (
                <field.TextField
                  id="webhook-count"
                  label={m.automation_opt_count()}
                  type="number"
                  inputMode="numeric"
                  inputClassName="bg-ground"
                />
              )
            }}
          </form.AppField>
          <form.AppField
            name="windowMinutes"
            validators={{ onChange: whole(1, 1440) }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="webhook-window"
                  label={m.automation_opt_window()}
                  type="number"
                  inputMode="numeric"
                  inputClassName="bg-ground"
                />
              )
            }}
          </form.AppField>
        </div>
      )
    case 'flagged_join':
      return (
        <form.AppField
          name="flags"
          validators={{
            onChange: ({ value }) => {
              return value.length === 0 ? m.automation_error_flags() : undefined
            },
          }}
        >
          {(field) => {
            return (
              <field.CheckboxGroupField
                label={m.automation_opt_flags()}
                options={FLAGS.map((flag) => {
                  return { value: flag, label: flagLabel(flag) }
                })}
              />
            )
          }}
        </form.AppField>
      )
    case 'moderation':
      return (
        <div className="space-y-2">
          <form.AppField name="bans">
            {(field) => {
              return (
                <field.CheckboxField
                  id="webhook-bans"
                  label={m.automation_opt_bans()}
                />
              )
            }}
          </form.AppField>
          <form.AppField name="kicks">
            {(field) => {
              return (
                <field.CheckboxField
                  id="webhook-kicks"
                  label={m.automation_opt_kicks()}
                />
              )
            }}
          </form.AppField>
        </div>
      )
    case 'performance':
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <form.AppField
            name="minFps"
            validators={{
              onChange: ({ value }) => {
                const number = Number(value)
                return value.trim() !== '' && number > 0 && number <= 1000
                  ? undefined
                  : m.communitysettings_error_range({ min: 1, max: 1000 })
              },
            }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="webhook-min-fps"
                  label={m.automation_opt_min_fps()}
                  hint={m.automation_opt_min_fps_hint()}
                  type="number"
                  inputMode="decimal"
                  inputClassName="bg-ground"
                />
              )
            }}
          </form.AppField>
          <form.AppField
            name="forSeconds"
            validators={{ onChange: whole(1, 3600) }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="webhook-for-seconds"
                  label={m.automation_opt_for_seconds()}
                  hint={m.automation_opt_for_seconds_hint()}
                  type="number"
                  inputMode="numeric"
                  inputClassName="bg-ground"
                />
              )
            }}
          </form.AppField>
        </div>
      )
    default:
      return <p className="text-sm text-muted">{m.automation_opt_none()}</p>
  }
}

interface Props {
  // a webhook to edit, 'new' to create, null while closed
  target: Webhook | 'new' | null
  onClose: () => void
}

export const WebhookDialog = ({ target, onClose }: Props): JSX.Element => {
  return (
    <Dialog
      open={target !== null}
      onClose={onClose}
      wide
      title={
        target === 'new' || target === null
          ? m.automation_webhook_new()
          : m.automation_webhook_edit()
      }
      description={m.automation_webhook_description()}
    >
      <WebhookForm
        webhook={target === 'new' || target === null ? undefined : target}
        onClose={onClose}
      />
    </Dialog>
  )
}
