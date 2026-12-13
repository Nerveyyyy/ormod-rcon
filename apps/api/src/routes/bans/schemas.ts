import { z } from 'zod'
import { listQuery, Page, PgText, SteamId } from '../../lib/schemas.js'
import { ServerParams } from '../servers/schemas.js'

const ServerId = ServerParams.shape.serverId

const Reason = PgText.trim().min(1).max(500)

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

export const BanParams = z.object({ banId: PgText })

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

export const listBansSchema = {
  querystring: ListBansQuery,
  response: { 200: BanPage },
}

export const banPlayerSchema = {
  body: CreateBanBody,
  response: { 201: Ban },
}

export const getBanSchema = {
  params: BanParams,
  response: { 200: Ban },
}

export const liftBanSchema = {
  params: BanParams,
  body: LiftBanBody.nullish(),
  response: { 200: Ban },
}
