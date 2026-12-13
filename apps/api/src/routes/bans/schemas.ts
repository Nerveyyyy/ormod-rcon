import { STEAM_ID } from 'ormod-rcon'
import { z } from 'zod'
import { listQuery, Page } from '../../lib/list.js'
import { ServerParams } from '../servers/schemas.js'

const SteamId = z.string().regex(STEAM_ID, 'not a SteamID64')

const ServerId = ServerParams.shape.serverId

const Reason = z
  .string()
  .trim()
  .min(1)
  .max(500)
  // postgres rejects a NUL in text
  .refine((value) => {
    return !value.includes('\0')
  })

export const Ban = z.object({
  id: z.string(),
  type: z.enum(['player', 'ip']),
  steamId: z.string().nullable(),
  reason: z.string(),
  scope: z.enum(['all', 'servers']),
  source: z.enum(['panel', 'game']),
  serverIds: z.array(z.string()),
  createdByUserId: z.string().nullable(),
  liftedAt: z.iso.datetime().nullable(),
  liftedByUserId: z.string().nullable(),
  liftReason: z.string().nullable(),
  createdAt: z.iso.datetime(),
})

export type Ban = z.output<typeof Ban>

export const BanParams = z.object({
  // postgres rejects a NUL in text
  banId: z.string().refine((value) => {
    return !value.includes('\0')
  }),
})

export const ListBansQuery = listQuery({
  sort: ['createdAt'],
  defaultSort: 'createdAt',
  filters: {
    active: z.stringbool().optional(),
    steamId: SteamId.optional(),
    source: z.enum(['panel', 'game']).optional(),
    serverId: ServerId.optional(),
  },
})

export type ListBansQuery = z.output<typeof ListBansQuery>

export const BanPage = Page(Ban)

export type BanPage = z.output<typeof BanPage>

export const CreateBanBody = z
  .object({
    steamId: SteamId,
    reason: Reason,
    scope: z.enum(['all', 'servers']),
    serverIds: z.array(ServerId).min(1).optional(),
  })
  .refine(
    (body) => {
      return (body.scope === 'servers') === (body.serverIds !== undefined)
    },
    {
      message:
        'serverIds is required for scope servers and not allowed otherwise',
      path: ['serverIds'],
    }
  )

export type CreateBanBody = z.output<typeof CreateBanBody>

export const LiftBanBody = z.object({ reason: Reason.optional() })

export type LiftBanBody = z.output<typeof LiftBanBody>
