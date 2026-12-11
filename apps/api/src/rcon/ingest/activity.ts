import { anticheatAlert, chatMessage, playerDeath } from '@ormod/database'
import type { EventHandlers, IngestDeps } from './types.js'

export const activityHandlers = ({
  db,
  live,
}: IngestDeps): Pick<
  EventHandlers,
  'player.chat' | 'player.death' | 'anticheat.alert'
> => {
  return {
    'player.chat': async (ctx, event, at, id) => {
      const [data] = await db
        .insert(chatMessage)
        .values({
          serverId: ctx.serverId,
          occurredAt: at,
          eventId: id,
          steamId: event.steamId,
          name: event.displayName,
          channel: event.channel,
          message: event.message,
        })
        .onConflictDoNothing({
          target: [chatMessage.serverId, chatMessage.eventId],
        })
        .returning()
      if (!data) return
      live.emit('record', {
        serverId: ctx.serverId,
        organizationId: ctx.organizationId,
        topic: 'chat',
        data,
      })
    },

    'player.death': async (ctx, event, at, id) => {
      const [data] = await db
        .insert(playerDeath)
        .values({
          serverId: ctx.serverId,
          occurredAt: at,
          eventId: id,
          steamId: event.steamId,
          killerSteamId: event.killerSteamId,
          killerName: event.killerName,
          killer: event.killer,
          weapon: event.weapon,
          cause: event.cause,
          distance: event.distance,
          headshot: event.headshot,
          x: event.location.x,
          y: event.location.y,
          z: event.location.z,
        })
        .onConflictDoNothing({
          target: [playerDeath.serverId, playerDeath.eventId],
        })
        .returning()
      if (!data) return
      live.emit('record', {
        serverId: ctx.serverId,
        organizationId: ctx.organizationId,
        topic: 'death',
        data,
      })
    },

    'anticheat.alert': async (ctx, event, at, id) => {
      const [data] = await db
        .insert(anticheatAlert)
        .values({
          serverId: ctx.serverId,
          occurredAt: at,
          eventId: id,
          steamId: event.steamId,
          violation: event.violation,
          x: event.location.x,
          y: event.location.y,
          z: event.location.z,
        })
        .onConflictDoNothing({
          target: [anticheatAlert.serverId, anticheatAlert.eventId],
        })
        .returning()
      if (!data) return
      live.emit('record', {
        serverId: ctx.serverId,
        organizationId: ctx.organizationId,
        topic: 'anticheat',
        data,
      })
    },
  }
}
