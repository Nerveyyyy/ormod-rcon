import { playerPosition, serverWorld } from '@ormod/database'
import type { PlayerEntry } from 'ormod-rcon'
import type { RconContext } from '../manager.js'
import { isReadyPlayer } from './sessions.js'
import type { IngestDeps } from './types.js'

const SMALLINT_MAX = 32_767
const SMALLINT_MIN = -32_768
// ticks are 100 ns since 0001-01-01
const EPOCH_OFFSET_MS = 62_135_596_800_000

const metres = (value: number): number => {
  return Math.max(SMALLINT_MIN, Math.min(SMALLINT_MAX, Math.round(value)))
}

export const positionHandlers = (deps: IngestDeps) => {
  const { db, log } = deps
  // null is a server without a seed or wipe time, so it is asked once per ready
  const worlds = new Map<string, string | null>()

  const findWorld = async (ctx: RconContext): Promise<string | null> => {
    const settings = await ctx.rcon.server.settings()
    const seed = settings.WorldSeed
    const ticks = settings.ServerWipeTime
    const usable =
      (typeof seed === 'string' ? seed !== '' : typeof seed === 'number') &&
      typeof ticks === 'number' &&
      ticks > 0
    if (!usable) {
      log.warn(
        { serverId: ctx.serverId },
        'server has no world seed or wipe time'
      )
      return null
    }
    const wipedAt = new Date(Math.round(ticks / 10_000 - EPOCH_OFFSET_MS))
    const [row] = await db
      .insert(serverWorld)
      .values({
        serverId: ctx.serverId,
        seed: String(seed),
        wipedAt,
        firstSeenAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [serverWorld.serverId, serverWorld.seed, serverWorld.wipedAt],
        set: { seed: String(seed) },
      })
      .returning({ id: serverWorld.id })
    return row?.id ?? null
  }

  // throws when the settings read fails, and caches nothing then
  const world = async (ctx: RconContext): Promise<string | null> => {
    const cached = worlds.get(ctx.serverId)
    if (cached !== undefined) return cached
    const found = await findWorld(ctx)
    worlds.set(ctx.serverId, found)
    return found
  }

  return {
    reset: (serverId: string) => {
      worlds.delete(serverId)
    },

    world,

    save: async (ctx: RconContext, players: PlayerEntry[]) => {
      const ready = players.filter(isReadyPlayer)
      if (ready.length === 0) return

      let worldId: string | null = null
      try {
        worldId = await world(ctx)
      } catch (err) {
        log.warn({ err, serverId: ctx.serverId }, 'could not read the world')
      }

      // a game build from before look and vehicleId sends neither
      const looks = ready.every((entry) => {
        return entry.look !== undefined
      })
      const vehicles = ready.every((entry) => {
        return entry.vehicleId !== undefined
      })
      await db
        .insert(playerPosition)
        .values({
          serverId: ctx.serverId,
          recordedAt: new Date(),
          worldId,
          steamIds: ready.map((entry) => {
            return BigInt(entry.steamId)
          }),
          x: ready.map((entry) => {
            return metres(entry.location.x)
          }),
          y: ready.map((entry) => {
            return metres(entry.location.y)
          }),
          z: ready.map((entry) => {
            return metres(entry.location.z)
          }),
          px: ready.map((entry) => {
            return entry.location.x
          }),
          py: ready.map((entry) => {
            return entry.location.y
          }),
          pz: ready.map((entry) => {
            return entry.location.z
          }),
          lookX: looks
            ? ready.map((entry) => {
                return entry.look.x
              })
            : null,
          lookY: looks
            ? ready.map((entry) => {
                return entry.look.y
              })
            : null,
          lookZ: looks
            ? ready.map((entry) => {
                return entry.look.z
              })
            : null,
          vehicleIds: vehicles
            ? ready.map((entry) => {
                return entry.vehicleId
              })
            : null,
        })
        .onConflictDoNothing()
    },
  }
}
