import { IconKey } from '@tabler/icons-react'
import type { JSX } from 'react'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import { useSignInPasskey } from './queries'

interface Props {
  onComplete: () => void
  onBack: () => void
}

// the browser only opens its passkey prompt after a click
export const PasskeyForm = ({ onComplete, onBack }: Props): JSX.Element => {
  const signIn = useSignInPasskey()

  return (
    <div className="auth-form auth-form--stacked">
      {signIn.error && (
        <FormError className="mb-3">{errorMessage(signIn.error)}</FormError>
      )}

      <Button
        type="button"
        variant="glow"
        size="lg"
        className="mt-1 w-full"
        autoFocus
        disabled={signIn.isPending}
        onClick={() => {
          signIn.mutate(undefined, { onSuccess: onComplete })
        }}
      >
        <IconKey size={16} stroke={1.75} aria-hidden="true" />
        {m.auth_passkey_submit()}
      </Button>

      <Button type="button" variant="muted" size="sm" onClick={onBack}>
        {m.auth_twofactor_back()}
      </Button>
    </div>
  )
}
