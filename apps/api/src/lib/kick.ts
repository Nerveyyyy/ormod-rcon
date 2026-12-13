import type { Redis } from '@ormod/redis'
import type { Rcon } from 'ormod-rcon'

export const kickMarker = (serverId: string, steamId: string): string => {
  return `kick:${serverId}:${steamId}`
}

// The game may emit its kick event before it answers the command, so the
// marker is set first and dropped again when the kick fails.
export const sendKick = async (
  redis: Redis,
  rcon: Rcon,
  serverId: string,
  steamId: string,
  reason?: string
): Promise<void> => {
  const key = kickMarker(serverId, steamId)
  await redis.set(key, '1', 'PX', 10_000)
  try {
    await rcon.players.kick(steamId, reason)
  } catch (err) {
    await redis.del(key)
    throw err
  }
}
