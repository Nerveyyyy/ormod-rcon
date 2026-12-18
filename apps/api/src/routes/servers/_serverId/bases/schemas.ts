import { z } from 'zod'
import { ServerParams } from '#routes/servers/schemas.js'

export const ServerBase = z.object({
  id: z.string(),
  gameBaseId: z.number(),
  x: z.number(),
  y: z.number(),
  z: z.number(),
  poi: z.boolean(),
  active: z.boolean().nullable(),
  teamAllowed: z.boolean().nullable(),
  authorized: z.array(
    z.object({
      steamId: z.string(),
      name: z.string().nullable(),
      owner: z.boolean(),
      authorizedAt: z.iso.datetime(),
    })
  ),
})

export const listServerBasesSchema = {
  params: ServerParams,
  response: { 200: z.object({ items: z.array(ServerBase) }) },
}
