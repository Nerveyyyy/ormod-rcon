import { gameAudit } from '@ormod/database'
import type { RconContext } from '../manager.js'
import type { EventHandlers, IngestDeps } from './types.js'

type AuditValues = Omit<
  typeof gameAudit.$inferInsert,
  'serverId' | 'occurredAt' | 'eventId'
>

export const gameAuditHandlers = (
  deps: IngestDeps
): Pick<
  EventHandlers,
  | 'player.kick'
  | 'player.ban'
  | 'player.unban'
  | 'player.permission.change'
  | 'server.setting.change'
  | 'server.command.executed'
> & {
  record: (
    ctx: RconContext,
    at: Date,
    id: string | null,
    values: AuditValues
  ) => Promise<void>
} => {
  const { db, live } = deps

  const record = async (
    ctx: RconContext,
    at: Date,
    id: string | null,
    values: AuditValues
  ) => {
    const [data] = await db
      .insert(gameAudit)
      .values({
        ...values,
        serverId: ctx.serverId,
        occurredAt: at,
        eventId: id,
      })
      .onConflictDoNothing({
        target: [gameAudit.serverId, gameAudit.eventId],
      })
      .returning()
    if (!data) return
    live.emit('record', {
      serverId: ctx.serverId,
      organizationId: ctx.organizationId,
      topic: 'game_audit',
      data,
    })
  }

  return {
    record,
    'player.kick': (ctx, { steamId, reason }, at, id) => {
      return record(ctx, at, id, { kind: 'kick', steamId, reason })
    },
    'player.ban': (ctx, { steamId, reason }, at, id) => {
      return record(ctx, at, id, { kind: 'ban', steamId, reason })
    },
    'player.unban': (ctx, { steamId, reason }, at, id) => {
      return record(ctx, at, id, { kind: 'unban', steamId, reason })
    },
    'player.permission.change': (ctx, { steamId, permission }, at, id) => {
      return record(ctx, at, id, {
        kind: 'permission_change',
        steamId,
        permission,
      })
    },
    'server.setting.change': (ctx, { setting, value }, at, id) => {
      return record(ctx, at, id, { kind: 'setting_change', setting, value })
    },
    'server.command.executed': (ctx, { steamId, command }, at, id) => {
      return record(ctx, at, id, {
        kind: 'command_executed',
        steamId,
        command,
      })
    },
  }
}
