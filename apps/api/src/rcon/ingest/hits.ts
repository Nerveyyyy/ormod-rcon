import { playerHit } from '@ormod/database'
import type { EventHandlers, IngestDeps } from './types.js'

const orNull = (value: string): string | null => {
  return value === '' ? null : value
}

export const hitHandlers = ({
  db,
}: IngestDeps): Pick<EventHandlers, 'player.hit'> => {
  return {
    'player.hit': async (ctx, event, at, id) => {
      await db
        .insert(playerHit)
        .values({
          serverId: ctx.serverId,
          occurredAt: at,
          eventId: id,
          bulletId: event.bulletId,
          shooterSteamId: orNull(event.shooterSteamId),
          shooter: orNull(event.shooter),
          weapon: orNull(event.weapon),
          shooterX: event.shooterLocation.x,
          shooterY: event.shooterLocation.y,
          shooterZ: event.shooterLocation.z,
          shooterLookX: event.shooterLook.x,
          shooterLookY: event.shooterLook.y,
          shooterLookZ: event.shooterLook.z,
          targetSteamId: orNull(event.targetSteamId),
          target: orNull(event.target),
          targetX: event.targetLocation.x,
          targetY: event.targetLocation.y,
          targetZ: event.targetLocation.z,
          hitLocation: orNull(event.hitLocation),
          bulletType: orNull(event.bulletType),
          distance: event.distance,
          penetration: event.penetration,
          oldHp: event.oldHP,
          newHp: event.newHP,
        })
        .onConflictDoNothing({
          target: [playerHit.serverId, playerHit.eventId],
        })
    },
  }
}
