import type { GameEvent } from 'ormod-rcon'
import type { RconHandlers } from '../manager.js'
import { writeSave } from '../timeseries.js'
import { activityHandlers } from './activity.js'
import { gameAuditHandlers } from './game-audit.js'
import { sessionHandlers } from './sessions.js'
import type { EventHandlers, IngestDeps } from './types.js'

type AnyHandler = (
  ctx: Parameters<RconHandlers['onEvent']>[0],
  event: GameEvent,
  at: Date,
  id: string
) => Promise<void> | void

export const createIngest = (deps: IngestDeps): RconHandlers => {
  const { redis, log, live } = deps
  const sessions = sessionHandlers(deps)
  const audit = gameAuditHandlers(deps)

  const handlers: EventHandlers = {
    ...activityHandlers(deps),
    'player.join': sessions['player.join'],
    'player.leave': sessions['player.leave'],
    'player.kick': audit['player.kick'],
    'player.ban': audit['player.ban'],
    'player.unban': audit['player.unban'],
    'player.permission.change': audit['player.permission.change'],
    'server.setting.change': audit['server.setting.change'],
    'server.command.executed': audit['server.command.executed'],
    'server.save': async (ctx, event, at) => {
      await writeSave(redis, ctx.serverId, at.getTime(), event.durationMs)
    },
    // the manager reads it for the gap cause
    'server.shutdown': () => {},
  }

  const warned = new Set<string>()
  const lastUptime = new Map<string, number>()

  return {
    onEvent: async (ctx, event, timestamp, id) => {
      if (!Object.hasOwn(handlers, event.name)) {
        if (!warned.has(event.name)) {
          warned.add(event.name)
          log.warn({ name: event.name }, 'unknown rcon event')
        }
        return
      }
      const handler = handlers[event.name as keyof EventHandlers] as AnyHandler
      await handler(ctx, event, new Date(timestamp), id)
    },

    onReady: async (ctx) => {
      await sessions.reconcile(ctx)
    },

    onInfo: async (ctx, info) => {
      live.emit('info', {
        serverId: ctx.serverId,
        organizationId: ctx.organizationId,
        info,
      })
      const last = lastUptime.get(ctx.serverId)
      lastUptime.set(ctx.serverId, info.uptimeMs)
      if (last !== undefined && info.uptimeMs < last) {
        await audit.record(ctx, new Date(), null, { kind: 'restart' })
      }
    },
  }
}
