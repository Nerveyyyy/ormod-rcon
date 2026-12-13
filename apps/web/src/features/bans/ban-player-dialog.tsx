import { useQueryClient } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useState } from 'react'
import { useAppForm } from '@/components/form/use-app-form'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { FormError } from '@/components/ui/form-error'
import { playerQueryOptions } from '@/features/players/queries'
import { ApiError } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { isSteamId } from '@/lib/steam-id'
import { m } from '@/paraglide/messages.js'
import { BanDialog } from './ban-dialog'

interface Target {
  steamId: string
  name: string
}

interface FormProps {
  onFound: (player: Target) => void
  onClose: () => void
}

const LookupForm = ({ onFound, onClose }: FormProps): JSX.Element => {
  const queryClient = useQueryClient()
  const [error, setError] = useState<unknown>(null)
  const [pending, setPending] = useState(false)
  const form = useAppForm({
    defaultValues: { steamId: '' },
    onSubmit: async ({ value }): Promise<void> => {
      const steamId = value.steamId.trim()
      setError(null)
      setPending(true)
      try {
        const profile = await queryClient.fetchQuery(
          playerQueryOptions(steamId)
        )
        onFound({ steamId, name: profile.name })
      } catch (err) {
        // the api bans by Steam ID, so a player the panel has not seen is fine
        if (err instanceof ApiError && err.code === 'PLAYER_NOT_FOUND') {
          onFound({ steamId, name: steamId })
        } else setError(err)
      } finally {
        setPending(false)
      }
    },
  })

  return (
    <form.AppForm>
      <form.Form className="space-y-4" noValidate>
        {error !== null && <FormError>{errorMessage(error)}</FormError>}
        <form.AppField
          name="steamId"
          validators={{
            onChange: ({ value }) => {
              return isSteamId(value.trim())
                ? undefined
                : m.bans_new_steamid_error()
            },
          }}
        >
          {(field) => {
            return (
              <field.TextField
                id="ban-steam-id"
                label={m.bans_new_steamid()}
                inputClassName="bg-ground font-mono"
                autoFocus
                autoComplete="off"
                spellCheck={false}
                inputMode="numeric"
                maxLength={17}
              />
            )
          }}
        </form.AppField>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="plain" onClick={onClose}>
            {m.common_cancel()}
          </Button>
          <Button type="submit" variant="light" disabled={pending}>
            {m.bans_new_continue()}
          </Button>
        </div>
      </form.Form>
    </form.AppForm>
  )
}

interface Props {
  open: boolean
  onClose: () => void
}

// asks for a Steam ID, then hands over to the ban dialog
export const BanPlayerDialog = ({ open, onClose }: Props): JSX.Element => {
  const [player, setPlayer] = useState<Target | null>(null)

  return (
    <>
      <Dialog
        open={open && player === null}
        onClose={() => {
          if (player === null) onClose()
        }}
        title={m.bans_new_title()}
        description={m.bans_new_description()}
      >
        <LookupForm onFound={setPlayer} onClose={onClose} />
      </Dialog>
      <BanDialog
        player={open ? player : null}
        onClose={() => {
          setPlayer(null)
          onClose()
        }}
      />
    </>
  )
}
