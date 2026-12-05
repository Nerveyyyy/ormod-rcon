import { z } from 'zod'

export const Ready = z.object({
  status: z.enum(['ready', 'unavailable']),
  database: z.boolean(),
  redis: z.boolean(),
  server: z.object({
    eventLoopDelay: z.number(),
    eventLoopUtilized: z.number(),
    rssBytes: z.number(),
    heapUsed: z.number(),
  }),
})

export type Ready = z.output<typeof Ready>
