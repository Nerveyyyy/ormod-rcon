import { z } from 'zod'

export const ConnectionStatus = z.object({
  state: z.enum([
    'disabled',
    'connecting',
    'online',
    'retrying',
    'auth_failed',
  ]),
  lastError: z.string().nullable(),
})
export type ConnectionStatus = z.output<typeof ConnectionStatus>
