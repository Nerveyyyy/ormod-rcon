import { IconKey } from '@tabler/icons-react'
import { useForm } from '@tanstack/react-form'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { Input } from '@/components/ui/input'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import {
  passkeysQueryOptions,
  useAddPasskey,
  useDeletePasskey,
} from './queries'

export const PasskeySection = (): JSX.Element => {
  const passkeys = useQuery(passkeysQueryOptions)
  const addPasskey = useAddPasskey()
  const deletePasskey = useDeletePasskey()
  const [confirmingId, setConfirmingId] = useState<string>()

  const form = useForm({
    defaultValues: { name: '' },
    onSubmit: ({ value, formApi }): void => {
      deletePasskey.reset()
      const name =
        value.name.trim() ||
        m.account_passkeys_default_name({
          date: new Date().toLocaleDateString(),
        })
      addPasskey.mutate(
        { name },
        {
          onSuccess: (): void => {
            formApi.reset()
            toast.success(m.account_passkeys_added())
          },
        }
      )
    },
  })

  const error = addPasskey.error ?? deletePasskey.error ?? passkeys.error

  return (
    <section className="max-w-xl space-y-4 rounded-md border border-border bg-card p-5">
      <header className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">
          {m.account_passkeys_title()}
        </h2>
        <p className="text-sm text-muted-foreground">
          {m.account_passkeys_description()}
        </p>
      </header>

      {error && <FormError>{errorMessage(error)}</FormError>}

      {passkeys.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {m.account_passkeys_empty()}
        </p>
      )}

      {passkeys.data && passkeys.data.length > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {passkeys.data.map((passkey) => {
            return (
              <li key={passkey.id} className="flex items-center gap-3 py-2">
                <IconKey size={16} className="text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-foreground">
                    {passkey.name || m.account_passkeys_unnamed()}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {m.account_passkeys_created({
                      date: new Date(passkey.createdAt).toLocaleDateString(),
                    })}
                  </div>
                </div>
                {confirmingId === passkey.id ? (
                  <div className="flex gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      autoFocus
                      disabled={deletePasskey.isPending}
                      onClick={() => {
                        addPasskey.reset()
                        deletePasskey.mutate(
                          { id: passkey.id },
                          {
                            onSuccess: () => {
                              toast.success(m.account_passkeys_removed())
                            },
                            onSettled: () => {
                              setConfirmingId(undefined)
                            },
                          }
                        )
                      }}
                    >
                      {m.account_passkeys_remove_confirm()}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={deletePasskey.isPending}
                      onClick={() => {
                        setConfirmingId(undefined)
                      }}
                    >
                      {m.account_passkeys_remove_cancel()}
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={deletePasskey.isPending}
                    onClick={() => {
                      setConfirmingId(passkey.id)
                    }}
                  >
                    {m.account_passkeys_remove()}
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <form.Field name="name">
          {(field) => {
            return (
              <div className="flex-1 space-y-1">
                <label
                  htmlFor="passkey-name"
                  className="text-sm text-muted-foreground"
                >
                  {m.common_name()}
                </label>
                <Input
                  id="passkey-name"
                  maxLength={64}
                  placeholder={m.account_passkeys_name_placeholder()}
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
        <Button type="submit" disabled={addPasskey.isPending}>
          {addPasskey.isPending
            ? m.account_passkeys_adding()
            : m.account_passkeys_add()}
        </Button>
      </form>
    </section>
  )
}
