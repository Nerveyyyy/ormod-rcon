import type { Tone } from '@/components/ui/state-dot'
import { m } from '@/paraglide/messages.js'
import type { ConnectionState } from './queries'

export const STATE_TONE = {
  online: 'ok',
  connecting: 'restarting',
  retrying: 'watch',
  auth_failed: 'bad',
  disabled: 'offline',
} satisfies Record<ConnectionState, Tone>

export const STATE_LABEL = {
  online: m.servers_state_online,
  connecting: m.servers_state_connecting,
  retrying: m.servers_state_retrying,
  auth_failed: m.servers_state_auth_failed,
  disabled: m.servers_state_disabled,
} satisfies Record<ConnectionState, () => string>
