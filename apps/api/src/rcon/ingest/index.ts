import type { GameEvent } from 'ormod-rcon'
import { syncAdmins } from '../admins.js'
import { recordGameBan, recordGameUnban, syncBans } from '../bans.js'
import type { RconContext, RconHandlers } from '../manager.js'
import { syncMutes } from '../mutes.js'
import { writeSave } from '../timeseries.js'
import { activityHandlers } from './activity.js'
import { baseHandlers } from './bases.js'
import { gameAuditHandlers } from './game-audit.js'
import { hitHandlers } from './hits.js'
import { positionHandlers } from './positions.js'
import { serverStateHandler } from './server-state.js'
import { sessionHandlers } from './sessions.js'
import { teamHandlers } from './teams.js'
import type { EventHandlers, IngestDeps } from './types.js'

type AnyHandler = (
  ctx: Parameters<RconHandlers['onEvent']>[0],
  event: GameEvent,
  at: Date,
  id: string
) => Promise<void> | void

const SYNC_MS = 300_000

export const createIngest = (deps: IngestDeps): RconHandlers => {
  const { db, redis, log, live } = deps
  const sessions = sessionHandlers(deps)
  const audit = gameAuditHandlers(deps)
  const positions = positionHandlers(deps)
  const teams = teamHandlers(deps)
  const bases = baseHandlers(deps, positions.world)
  const recordState = serverStateHandler(deps)

  const handlers: EventHandlers = {
    ...activityHandlers(deps),
    ...hitHandlers(deps),
    'base.auth': bases['base.auth'],
    'base.clear': bases['base.clear'],
    'team.create': teams['team.create'],
    'team.join': teams['team.join'],
    'team.leave': teams['team.leave'],
    'player.join': sessions['player.join'],
    'player.leave': sessions['player.leave'],
    'player.kick': audit['player.kick'],
    'player.ban': async (ctx, event, at, id) => {
      await audit['player.ban'](ctx, event, at, id)
      await recordGameBan(db, ctx, event.steamId, event.reason)
    },
    'player.unban': async (ctx, event, at, id) => {
      await audit['player.unban'](ctx, event, at, id)
      await recordGameUnban(db, ctx, event.steamId)
    },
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
  const lastSync = new Map<string, number>()
  // servers whose panel mutes have not been sent back since the last ready
  const reapplyDue = new Set<string>()

  const muteSync = async (ctx: RconContext) => {
    lastSync.set(ctx.serverId, Date.now())
    const reapply = reapplyDue.has(ctx.serverId)
    try {
      await syncMutes(db, ctx, { reapply })
      reapplyDue.delete(ctx.serverId)
    } catch (err) {
      log.warn({ err, serverId: ctx.serverId }, 'could not sync mutes')
    }
  }

  const baseSync = async (ctx: RconContext) => {
    try {
      await bases.reconcile(ctx)
    } catch (err) {
      log.warn({ err, serverId: ctx.serverId }, 'could not sync bases')
    }
  }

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
      positions.reset(ctx.serverId)
      await sessions.reconcile(ctx)
      try {
        await teams.reconcile(ctx)
      } catch (err) {
        log.warn({ err, serverId: ctx.serverId }, 'could not reconcile teams')
      }
      // outside the write chain, so a slow ban list cannot stall the events
      syncBans(db, ctx).catch((err: unknown) => {
        log.warn({ err, serverId: ctx.serverId }, 'could not sync bans')
      })
      syncAdmins(db, ctx).catch((err: unknown) => {
        log.warn({ err, serverId: ctx.serverId }, 'could not sync admins')
      })
      // inside the write chain: a reconcile tick in between would close the
      // panel mutes the game lost in a restart. A failed reapply is retried
      // by the next sync, so a reconcile never runs before it succeeds.
      reapplyDue.add(ctx.serverId)
      await muteSync(ctx)
      await baseSync(ctx)
    },

    onPlayers: async (ctx, players) => {
      try {
        await positions.save(ctx, players)
      } catch (err) {
        log.error({ err, serverId: ctx.serverId }, 'could not save positions')
      }
      await sessions.repair(ctx, players)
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
      const syncedAt = lastSync.get(ctx.serverId)
      if (syncedAt !== undefined && Date.now() - syncedAt >= SYNC_MS) {
        await muteSync(ctx)
        await baseSync(ctx)
      }
      await recordState(ctx, info)
    },
  }
}
