import { playerHit } from '@ormod/database'
import type { Vector3 } from 'ormod-rcon'
import type { EventHandlers, IngestDeps } from './types.js'

const orNull = (value: string): string | null => {
  return value === '' ? null : value
}

// the game sends 0,0,0 for a position it could not resolve
const known = (vector: Vector3): Vector3 | null => {
  return vector.x === 0 && vector.y === 0 && vector.z === 0 ? null : vector
}

export const hitHandlers = ({
  db,
}: IngestDeps): Pick<EventHandlers, 'player.hit'> => {
  return {
    'player.hit': async (ctx, event, at, id) => {
      const shooterAt = known(event.shooterLocation)
      const look = known(event.shooterLook)
      const targetAt = known(event.targetLocation)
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
          shooterX: shooterAt?.x ?? null,
          shooterY: shooterAt?.y ?? null,
          shooterZ: shooterAt?.z ?? null,
          shooterLookX: look?.x ?? null,
          shooterLookY: look?.y ?? null,
          shooterLookZ: look?.z ?? null,
          targetSteamId: orNull(event.targetSteamId),
          target: orNull(event.target),
          targetX: targetAt?.x ?? null,
          targetY: targetAt?.y ?? null,
          targetZ: targetAt?.z ?? null,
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
