import { useForm } from '@tanstack/react-form'
import type { JSX } from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import { useSetup } from './queries'

interface Props {
  onComplete: () => void
  onClosed: () => void
}

export const SetupForm = ({ onComplete, onClosed }: Props): JSX.Element => {
  const setup = useSetup()
  const [mismatch, setMismatch] = useState(false)

  const form = useForm({
    defaultValues: {
      communityName: '',
      name: '',
      email: '',
      password: '',
      confirm: '',
    },
    onSubmit: ({ value }): void => {
      const { confirm, ...input } = value
      setMismatch(input.password !== confirm)
      if (input.password !== confirm) return
      setup.mutate(input, {
        onSuccess: onComplete,
        onError: (error): void => {
          if (error instanceof ApiError && error.statusCode === 404) onClosed()
        },
      })
    },
  })

  return (
    <form
      className="auth-form auth-form--stacked"
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        void form.handleSubmit()
      }}
    >
      {mismatch && <FormError className="mb-3">{m.setup_mismatch()}</FormError>}
      {setup.error && (
        <FormError className="mb-3">{errorMessage(setup.error)}</FormError>
      )}

      <form.Field name="communityName">
        {(field) => {
          return (
            <div className="auth-form-group">
              <Label htmlFor="setup-community">
                {m.setup_community_label()}
              </Label>
              <Input
                variant="filled"
                id="setup-community"
                autoFocus
                required
                maxLength={100}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => {
                  field.handleChange(e.target.value)
                }}
              />
            </div>
          )
        }}
      </form.Field>

      <form.Field name="name">
        {(field) => {
          return (
            <div className="auth-form-group">
              <Label htmlFor="setup-name">{m.setup_name_label()}</Label>
              <Input
                variant="filled"
                id="setup-name"
                autoComplete="name"
                required
                maxLength={100}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => {
                  field.handleChange(e.target.value)
                }}
              />
            </div>
          )
        }}
      </form.Field>

      <form.Field name="email">
        {(field) => {
          return (
            <div className="auth-form-group">
              <Label htmlFor="setup-email">{m.common_email()}</Label>
              <Input
                variant="filled"
                id="setup-email"
                type="email"
                autoComplete="email"
                required
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => {
                  field.handleChange(e.target.value)
                }}
              />
            </div>
          )
        }}
      </form.Field>

      <form.Field name="password">
        {(field) => {
          return (
            <div className="auth-form-group">
              <Label htmlFor="setup-password">{m.common_password()}</Label>
              <Input
                variant="filled"
                id="setup-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={128}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => {
                  field.handleChange(e.target.value)
                }}
              />
            </div>
          )
        }}
      </form.Field>

      <form.Field name="confirm">
        {(field) => {
          return (
            <div className="auth-form-group">
              <Label htmlFor="setup-confirm">{m.setup_confirm_label()}</Label>
              <Input
                variant="filled"
                id="setup-confirm"
                type="password"
                autoComplete="new-password"
                required
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => {
                  field.handleChange(e.target.value)
                }}
              />
            </div>
          )
        }}
      </form.Field>

      <Button
        type="submit"
        variant="glow"
        size="lg"
        className="mt-1 w-full"
        disabled={setup.isPending}
      >
        {setup.isPending ? m.setup_submitting() : m.setup_submit()}
      </Button>
    </form>
  )
}
