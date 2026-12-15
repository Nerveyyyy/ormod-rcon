import type { Server, UpdateServerBody } from '@ormod/api/schemas/servers'
import type { JSX } from 'react'
import { useAppForm } from '@/components/form/use-app-form'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'

interface Props {
  // without a server the form creates one and the password is required
  server?: Server
  readOnly?: boolean
  pending: boolean
  error: unknown
  onSubmit: (body: UpdateServerBody) => void
}

const required = (max: number, message: string) => {
  return ({ value }: { value: string }): string | undefined => {
    const length = value.trim().length
    return length < 1 || length > max ? message : undefined
  }
}

const validPort = ({ value }: { value: string }): string | undefined => {
  const port = Number(value)
  return /^\d+$/.test(value) && port >= 1 && port <= 65_535
    ? undefined
    : m.servers_error_port()
}

export const ServerForm = ({
  server,
  readOnly = false,
  pending,
  error,
  onSubmit,
}: Props): JSX.Element => {
  const editing = server !== undefined

  const form = useAppForm({
    defaultValues: {
      name: server?.name ?? '',
      host: server?.host ?? '',
      port: server ? String(server.port) : '',
      password: '',
      secure: server?.secure ?? false,
      enabled: server?.enabled ?? true,
    },
    onSubmit: ({ value }): void => {
      onSubmit({
        name: value.name.trim(),
        host: value.host.trim(),
        port: Number(value.port),
        secure: value.secure,
        enabled: value.enabled,
        ...(value.password === '' ? {} : { password: value.password }),
      })
    },
  })

  return (
    <form.AppForm>
      <form.Form className="max-w-3xl" noValidate>
        {error !== null && error !== undefined && (
          <FormError className="mb-3">{errorMessage(error)}</FormError>
        )}

        <form.AppField
          name="name"
          validators={{
            onChange: required(100, m.servers_error_name()),
          }}
        >
          {(field) => {
            return (
              <field.TextField
                id="server-name"
                label={m.common_name()}
                autoFocus={!editing}
                maxLength={100}
                disabled={readOnly}
                row
              />
            )
          }}
        </form.AppField>

        <form.AppField
          name="host"
          validators={{
            onChange: required(255, m.servers_error_host()),
          }}
        >
          {(field) => {
            return (
              <field.TextField
                id="server-host"
                label={m.servers_field_host()}
                maxLength={255}
                disabled={readOnly}
                row
              />
            )
          }}
        </form.AppField>

        <form.AppField name="port" validators={{ onChange: validPort }}>
          {(field) => {
            return (
              <field.TextField
                id="server-port"
                label={m.servers_field_port()}
                type="number"
                inputMode="numeric"
                disabled={readOnly}
                row
              />
            )
          }}
        </form.AppField>

        {!readOnly && (
          <form.AppField
            name="password"
            validators={{
              onChange: ({ value }) => {
                if (editing && value === '') return undefined
                return value.length < 1 || value.length > 256
                  ? m.servers_error_password()
                  : undefined
              },
            }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="server-password"
                  label={m.common_password()}
                  type="password"
                  autoComplete="new-password"
                  maxLength={256}
                  hint={editing ? m.servers_password_hint() : undefined}
                  row
                />
              )
            }}
          </form.AppField>
        )}

        <form.AppField name="secure">
          {(field) => {
            return (
              <field.CheckboxField
                id="server-secure"
                label={m.servers_field_secure()}
                disabled={readOnly}
                row
              />
            )
          }}
        </form.AppField>

        <form.AppField name="enabled">
          {(field) => {
            return (
              <field.CheckboxField
                id="server-enabled"
                label={m.servers_field_enabled()}
                hint={m.servers_enabled_hint()}
                disabled={readOnly}
                row
              />
            )
          }}
        </form.AppField>

        {!readOnly && (
          <Button type="submit" disabled={pending} className="mt-4">
            {pending && (editing ? m.servers_saving() : m.servers_creating())}
            {!pending && (editing ? m.servers_save() : m.servers_create())}
          </Button>
        )}
      </form.Form>
    </form.AppForm>
  )
}
