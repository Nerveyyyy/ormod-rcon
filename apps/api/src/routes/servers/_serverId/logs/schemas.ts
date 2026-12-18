import { z } from 'zod'
import { listQuery, Page, SteamId } from '#lib/schemas.js'
import { ServerParams } from '#routes/servers/schemas.js'

// chat is the only log with text to search, the others drop q
const byTime = <S extends string, F extends z.ZodRawShape>(
  sort: S,
  filters: F
) => {
  return listQuery({
    sort: [sort],
    defaultSort: sort,
    defaultOrder: 'desc',
    filters,
  }).omit({ q: true })
}

export const ListChatQuery = listQuery({
  sort: ['occurredAt'],
  defaultSort: 'occurredAt',
  defaultOrder: 'desc',
  filters: { steamId: SteamId.optional() },
})
const BySteamIdQuery = byTime('occurredAt', { steamId: SteamId.optional() })
export const ListConnectionGapsQuery = byTime('startedAt', {})

export const ChatMessage = z.object({
  id: z.string(),
  serverId: z.string(),
  occurredAt: z.iso.datetime(),
  eventId: z.string(),
  steamId: z.string(),
  name: z.string(),
  channel: z.string(),
  message: z.string(),
})

export const Death = z.object({
  id: z.string(),
  serverId: z.string(),
  occurredAt: z.iso.datetime(),
  eventId: z.string(),
  steamId: z.string(),
  name: z.string().nullable(),
  killerSteamId: z.string().nullable(),
  killerName: z.string().nullable(),
  killer: z.string().nullable(),
  weapon: z.string().nullable(),
  cause: z.string(),
  distance: z.number().nullable(),
  headshot: z.boolean(),
  x: z.number(),
  y: z.number(),
  z: z.number(),
})

export const AnticheatAlert = z.object({
  id: z.string(),
  serverId: z.string(),
  occurredAt: z.iso.datetime(),
  eventId: z.string(),
  steamId: z.string(),
  name: z.string().nullable(),
  violation: z.string(),
  x: z.number(),
  y: z.number(),
  z: z.number(),
})

export const GameAuditEntry = z.object({
  id: z.string(),
  serverId: z.string(),
  occurredAt: z.iso.datetime(),
  eventId: z.string().nullable(),
  steamId: z.string().nullable(),
  kind: z.enum([
    'kick',
    'ban',
    'unban',
    'permission_change',
    'command_executed',
    'setting_change',
    'restart',
  ]),
  reason: z.string().nullable(),
  permission: z.string().nullable(),
  command: z.string().nullable(),
  setting: z.string().nullable(),
  value: z.string().nullable(),
  auditLogId: z.string().nullable(),
})

export const ListGameAuditQuery = byTime('occurredAt', {
  steamId: SteamId.optional(),
  kind: GameAuditEntry.shape.kind.optional(),
})

export const ConnectionGap = z.object({
  id: z.string(),
  serverId: z.string(),
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime().nullable(),
  cause: z.enum(['socket_drop', 'shutdown_event', 'auth_failed']),
})

export const TimelineEntry = z.object({
  id: z.string(),
  serverId: z.string(),
  occurredAt: z.iso.datetime(),
  kind: z.enum([
    'chat',
    'death',
    'anticheat',
    'audit',
    'join',
    'base_auth',
    'base_clear',
    'base_raid',
  ]),
  steamId: z.string().nullable(),
})

export type TimelineKind = z.output<typeof TimelineEntry>['kind']

export const ChatPage = Page(ChatMessage)
export const DeathPage = Page(Death)
export const AlertPage = Page(AnticheatAlert)
export const GameAuditPage = Page(GameAuditEntry)
export const GapPage = Page(ConnectionGap)
export const TimelinePage = Page(TimelineEntry)

export const listChatSchema = {
  params: ServerParams,
  querystring: ListChatQuery,
  response: { 200: ChatPage },
}

export const listDeathsSchema = {
  params: ServerParams,
  querystring: BySteamIdQuery,
  response: { 200: DeathPage },
}

export const listAnticheatAlertsSchema = {
  params: ServerParams,
  querystring: BySteamIdQuery,
  response: { 200: AlertPage },
}

export const listGameAuditSchema = {
  params: ServerParams,
  querystring: ListGameAuditQuery,
  response: { 200: GameAuditPage },
}

export const listConnectionGapsSchema = {
  params: ServerParams,
  querystring: ListConnectionGapsQuery,
  response: { 200: GapPage },
}

export const listServerTimelineSchema = {
  params: ServerParams,
  querystring: BySteamIdQuery,
  response: { 200: TimelinePage },
}
