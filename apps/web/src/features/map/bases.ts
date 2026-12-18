import type { listServerBasesSchema } from '@ormod/api/schemas/servers/_serverId/bases'
import type { z } from 'zod'

export type ServerBase = z.output<
  (typeof listServerBasesSchema.response)[200]
>['items'][number]

// the ones of the chosen player stand out, the rest step back
export type BaseState = 'plain' | 'mine' | 'other'

export const baseState = (
  base: ServerBase,
  steamId: string | undefined
): BaseState => {
  if (!steamId) return 'plain'
  return base.authorized.some((auth) => {
    return auth.steamId === steamId
  })
    ? 'mine'
    : 'other'
}
