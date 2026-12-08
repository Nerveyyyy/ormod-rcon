import { useMemo, useState } from 'react'
import type { JSX } from 'react'
import { useForm } from '@tanstack/react-form'
import { useQuery } from '@tanstack/react-query'
import { generate } from 'lean-qr'
import { toSvgDataURL } from 'lean-qr/extras/svg'
import { toast } from 'sonner'
import { m } from '@/paraglide/messages.js'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/lib/errors'
import { sessionQueryOptions } from '@/features/auth/queries'
import {
  useDisableTwoFactor,
  useEnableTwoFactor,
  useVerifyTotp,
} from './queries'

interface Setup {
  totpURI: string
  backupCodes: string[]
}

const PasswordForm = ({
  id,
  label,
  submitLabel,
  pending,
  onSubmit,
}: {
  id: string
  label: string
  submitLabel: string
  pending: boolean
  onSubmit: (password: string) => void
}): JSX.Element => {
  const form = useForm({
    defaultValues: { password: '' },
    onSubmit: ({ value, formApi }): void => {
      onSubmit(value.password)
      formApi.reset()
    },
  })

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        void form.handleSubmit()
      }}
    >
      <form.Field name="password">
        {(field) => {
          return (
            <div className="space-y-1">
              <Label htmlFor={id}>{label}</Label>
              <Input
                id={id}
                type="password"
                autoComplete="current-password"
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
      <Button type="submit" disabled={pending}>
        {submitLabel}
      </Button>
    </form>
  )
}

const SetupStep = ({
  totpURI,
  pending,
  onVerify,
}: {
  totpURI: string
  pending: boolean
  onVerify: (code: string) => void
}): JSX.Element => {
  const qr = useMemo(() => {
    return toSvgDataURL(generate(totpURI), {
      on: 'black',
      off: 'white',
      pad: 2,
    })
  }, [totpURI])
  const secret = new URL(totpURI).searchParams.get('secret')

  const form = useForm({
    defaultValues: { code: '' },
    onSubmit: ({ value }): void => {
      onVerify(value.code.trim())
    },
  })

  return (
    <div className="space-y-4">
      <p className="text-sm text-foreground">
        {m.account_twofactor_setup_intro()}
      </p>
      <img
        src={qr}
        alt={m.account_twofactor_qr_alt()}
        width={176}
        height={176}
        className="size-44 rounded-md bg-white"
      />
      {secret && (
        <div className="space-y-1">
          <div className="text-xs text-muted-foreground">
            {m.account_twofactor_key_label()}
          </div>
          <code className="block font-mono text-sm break-all text-foreground select-all">
            {secret}
          </code>
        </div>
      )}
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <form.Field name="code">
          {(field) => {
            return (
              <div className="space-y-1">
                <Label htmlFor="twofactor-code">
                  {m.account_twofactor_code_label()}
                </Label>
                <Input
                  id="twofactor-code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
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
        <Button type="submit" disabled={pending}>
          {pending
            ? m.account_twofactor_verifying()
            : m.account_twofactor_verify()}
        </Button>
      </form>
    </div>
  )
}

const BackupCodes = ({
  codes,
  onDone,
}: {
  codes: string[]
  onDone: () => void
}): JSX.Element => {
  return (
    <div className="space-y-3">
      <p className="text-sm text-foreground">
        {m.account_twofactor_backup_description()}
      </p>
      <ul className="grid grid-cols-2 gap-1 font-mono text-sm text-foreground">
        {codes.map((code) => {
          return <li key={code}>{code}</li>
        })}
      </ul>
      <div className="flex gap-2">
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(codes.join('\n'))
              toast.success(m.account_twofactor_copied())
            } catch {
              toast.error(m.error_generic())
            }
          }}
        >
          {m.account_twofactor_copy()}
        </Button>
        <Button onClick={onDone}>{m.account_twofactor_done()}</Button>
      </div>
    </div>
  )
}

export const TwoFactorSection = (): JSX.Element => {
  const me = useQuery(sessionQueryOptions).data?.user
  const enable = useEnableTwoFactor()
  const verify = useVerifyTotp()
  const disable = useDisableTwoFactor()
  const [setup, setSetup] = useState<Setup | null>(null)
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null)

  const error = enable.error ?? verify.error ?? disable.error

  const body = (): JSX.Element | null => {
    if (backupCodes) {
      return (
        <BackupCodes
          codes={backupCodes}
          onDone={() => {
            setBackupCodes(null)
          }}
        />
      )
    }
    if (setup) {
      return (
        <SetupStep
          totpURI={setup.totpURI}
          pending={verify.isPending}
          onVerify={(code) => {
            enable.reset()
            disable.reset()
            verify.mutate(
              { code },
              {
                onSuccess: (): void => {
                  setBackupCodes(setup.backupCodes)
                  setSetup(null)
                },
              }
            )
          }}
        />
      )
    }
    if (!me) return null
    if (me.twoFactorEnabled) {
      return (
        <div className="space-y-3">
          <p className="text-sm text-foreground">{m.account_twofactor_on()}</p>
          <PasswordForm
            id="twofactor-disable-password"
            label={m.common_password()}
            submitLabel={
              disable.isPending
                ? m.account_twofactor_disabling()
                : m.account_twofactor_disable()
            }
            pending={disable.isPending}
            onSubmit={(password) => {
              enable.reset()
              verify.reset()
              disable.mutate(
                { password },
                {
                  onSuccess: (): void => {
                    toast.success(m.account_twofactor_disabled())
                  },
                }
              )
            }}
          />
        </div>
      )
    }
    return (
      <PasswordForm
        id="twofactor-enable-password"
        label={m.common_password()}
        submitLabel={
          enable.isPending
            ? m.account_twofactor_enabling()
            : m.account_twofactor_enable()
        }
        pending={enable.isPending}
        onSubmit={(password) => {
          verify.reset()
          disable.reset()
          enable.mutate(
            { password },
            {
              onSuccess: (data): void => {
                if (data?.method === 'totp') setSetup(data)
              },
            }
          )
        }}
      />
    )
  }

  return (
    <section className="max-w-xl space-y-4 rounded-md border border-border bg-card p-5">
      <header className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">
          {m.account_twofactor_title()}
        </h2>
        <p className="text-sm text-muted-foreground">
          {m.account_twofactor_description()}
        </p>
      </header>

      {error && <FormError>{errorMessage(error)}</FormError>}

      {body()}
    </section>
  )
}
