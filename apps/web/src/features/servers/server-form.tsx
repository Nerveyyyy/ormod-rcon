import type { JSX } from 'react'
import { useForm } from '@tanstack/react-form'
import type { Server, UpdateServerBody } from '@ormod/api/schemas/servers'
import { m } from '@/paraglide/messages.js'
import { errorMessage } from '@/lib/errors'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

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

  const form = useForm({
    defaultValues: {
      name: server?.name ?? '',
      host: server?.host ?? '',
      port: server ? String(server.port) : '',
      password: '',
      secure: server?.secure ?? false,
    },
    onSubmit: ({ value }): void => {
      onSubmit({
        name: value.name.trim(),
        host: value.host.trim(),
        port: Number(value.port),
        secure: value.secure,
        ...(value.password === '' ? {} : { password: value.password }),
      })
    },
  })

  return (
    <form
      className="max-w-xl space-y-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        void form.handleSubmit()
      }}
    >
      {error !== null && error !== undefined && (
        <FormError>{errorMessage(error)}</FormError>
      )}

      <form.Field
        name="name"
        validators={{
          onChange: required(100, m.servers_error_name()),
        }}
      >
        {(field) => {
          const message = field.state.meta.errors[0]
          return (
            <div className="space-y-1.5">
              <Label htmlFor="server-name">{m.common_name()}</Label>
              <Input
                id="server-name"
                autoFocus={!editing}
                maxLength={100}
                disabled={readOnly}
                aria-invalid={message ? true : undefined}
                aria-describedby={message ? 'server-name-error' : undefined}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => {
                  field.handleChange(e.target.value)
                }}
              />
              {message && (
                <p id="server-name-error" className="text-xs text-destructive">
                  {message}
                </p>
              )}
            </div>
          )
        }}
      </form.Field>

      <form.Field
        name="host"
        validators={{
          onChange: required(255, m.servers_error_host()),
        }}
      >
        {(field) => {
          const message = field.state.meta.errors[0]
          return (
            <div className="space-y-1.5">
              <Label htmlFor="server-host">{m.servers_field_host()}</Label>
              <Input
                id="server-host"
                maxLength={255}
                disabled={readOnly}
                aria-invalid={message ? true : undefined}
                aria-describedby={message ? 'server-host-error' : undefined}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => {
                  field.handleChange(e.target.value)
                }}
              />
              {message && (
                <p id="server-host-error" className="text-xs text-destructive">
                  {message}
                </p>
              )}
            </div>
          )
        }}
      </form.Field>

      <form.Field name="port" validators={{ onChange: validPort }}>
        {(field) => {
          const message = field.state.meta.errors[0]
          return (
            <div className="space-y-1.5">
              <Label htmlFor="server-port">{m.servers_field_port()}</Label>
              <Input
                id="server-port"
                type="number"
                inputMode="numeric"
                disabled={readOnly}
                aria-invalid={message ? true : undefined}
                aria-describedby={message ? 'server-port-error' : undefined}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => {
                  field.handleChange(e.target.value)
                }}
              />
              {message && (
                <p id="server-port-error" className="text-xs text-destructive">
                  {message}
                </p>
              )}
            </div>
          )
        }}
      </form.Field>

      {!readOnly && (
        <form.Field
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
            const message = field.state.meta.errors[0]
            const hint = editing && !message
            let describedBy: string | undefined
            if (message) describedBy = 'server-password-error'
            else if (hint) describedBy = 'server-password-hint'
            return (
              <div className="space-y-1.5">
                <Label htmlFor="server-password">{m.common_password()}</Label>
                <Input
                  id="server-password"
                  type="password"
                  autoComplete="new-password"
                  maxLength={256}
                  aria-invalid={message ? true : undefined}
                  aria-describedby={describedBy}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    field.handleChange(e.target.value)
                  }}
                />
                {message && (
                  <p
                    id="server-password-error"
                    className="text-xs text-destructive"
                  >
                    {message}
                  </p>
                )}
                {hint && (
                  <p
                    id="server-password-hint"
                    className="text-xs text-muted-foreground"
                  >
                    {m.servers_password_hint()}
                  </p>
                )}
              </div>
            )
          }}
        </form.Field>
      )}

      <form.Field name="secure">
        {(field) => {
          return (
            <div className="flex items-center gap-2">
              <input
                id="server-secure"
                type="checkbox"
                className="size-4 accent-primary"
                disabled={readOnly}
                checked={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => {
                  field.handleChange(e.target.checked)
                }}
              />
              <Label htmlFor="server-secure">{m.servers_field_secure()}</Label>
            </div>
          )
        }}
      </form.Field>

      {!readOnly && (
        <Button type="submit" disabled={pending}>
          {pending && (editing ? m.servers_saving() : m.servers_creating())}
          {!pending && (editing ? m.servers_save() : m.servers_create())}
        </Button>
      )}
    </form>
  )
}
