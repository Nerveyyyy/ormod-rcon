import type { JSX } from 'react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'

// 76561198012373595 reads as 7656…73595
export const shortSteamId = (steamId: string): string => {
  return steamId.length > 10
    ? `${steamId.slice(0, 4)}…${steamId.slice(-5)}`
    : steamId
}

interface Props {
  steamId: string
  className?: string
}

export const SteamId = ({ steamId, className }: Props): JSX.Element => {
  return (
    <button
      type="button"
      title={steamId}
      aria-label={m.ui_steamid_copy({ steamId })}
      className={cn(
        'rounded-sm font-mono text-[13px] text-muted transition-colors duration-150 hover:text-fg',
        className
      )}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(steamId)
          toast(m.ui_steamid_copied())
        } catch {
          toast.error(m.error_generic())
        }
      }}
    >
      {shortSteamId(steamId)}
    </button>
  )
}
