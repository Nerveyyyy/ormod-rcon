import { z } from 'zod'

export const Health = z.object({
  status: z.literal('ok'),
  uptime: z.number(),
})

export type Health = z.output<typeof Health>
