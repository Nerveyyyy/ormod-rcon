import { desc, eq, serverState } from '@ormod/database'
import type { ServerInfo } from 'ormod-rcon'
import type { RconContext } from '../manager.js'
import type { IngestDeps } from './types.js'

type State = Pick<
  typeof serverState.$inferSelect,
  'day' | 'weather' | 'version'
>

const keyOf = ({ day, weather, version }: State): string => {
  return JSON.stringify([day, weather, version])
}

// Stores the game day, weather and version each time one of them changes.
export const serverStateHandler = ({ db }: Pick<IngestDeps, 'db'>) => {
  // the last stored state per server, read from the table once after a boot
  const last = new Map<string, string | null>()

  return async (ctx: RconContext, info: ServerInfo): Promise<void> => {
    const state: State = {
      day: info.day ?? null,
      weather: info.weather || null,
      version: info.version || null,
    }
    if (!last.has(ctx.serverId)) {
      const [row] = await db
        .select()
        .from(serverState)
        .where(eq(serverState.serverId, ctx.serverId))
        .orderBy(desc(serverState.recordedAt))
        .limit(1)
      last.set(ctx.serverId, row ? keyOf(row) : null)
    }
    const key = keyOf(state)
    if (last.get(ctx.serverId) === key) return
    await db
      .insert(serverState)
      .values({ serverId: ctx.serverId, recordedAt: new Date(), ...state })
    last.set(ctx.serverId, key)
  }
}
