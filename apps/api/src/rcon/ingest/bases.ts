import type { DbTransaction } from '@ormod/database'
import {
  and,
  base,
  baseAuth,
  baseClear,
  eq,
  inArray,
  isNull,
} from '@ormod/database'
import type { RconContext } from '../manager.js'
import type { EventHandlers, IngestDeps } from './types.js'

interface BaseValues {
  gameBaseId: number
  x: number
  y: number
  z: number
  poi: boolean
}

type Removal = 'cleared' | 'destroyed' | 'missing'

const upsertBase = async (
  tx: DbTransaction,
  serverId: string,
  worldId: string | null,
  at: Date,
  values: BaseValues,
  extra: {
    teamAllowed?: boolean
    active?: boolean
    clear?: { reason: Removal; at: Date }
  } = {}
): Promise<string> => {
  const clear = {
    clearedAt: extra.clear?.at ?? null,
    clearReason: extra.clear?.reason ?? null,
  }
  const known = {
    teamAllowed: extra.teamAllowed,
    active: extra.active,
  }
  const [row] = await tx
    .insert(base)
    .values({
      serverId,
      worldId,
      firstSeenAt: at,
      lastSeenAt: at,
      ...values,
      ...known,
      ...clear,
    })
    .onConflictDoUpdate({
      target: [base.serverId, base.worldId, base.gameBaseId],
      set: {
        x: values.x,
        y: values.y,
        z: values.z,
        poi: values.poi,
        lastSeenAt: at,
        ...known,
        ...clear,
      },
    })
    .returning({ id: base.id })
  return row!.id
}

const closeAuths = (
  tx: DbTransaction,
  ids: string[],
  at: Date,
  reason: Removal
) => {
  return tx
    .update(baseAuth)
    .set({ removedAt: at, removeReason: reason })
    .where(inArray(baseAuth.id, ids))
}

export const baseHandlers = (
  { db, log }: Pick<IngestDeps, 'db' | 'log'>,
  world: (ctx: RconContext) => Promise<string | null>
): Pick<EventHandlers, 'base.auth' | 'base.clear'> & {
  reconcile: (ctx: RconContext) => Promise<void>
} => {
  return {
    'base.auth': async (ctx, event, at, id) => {
      const worldId = await world(ctx)
      await db.transaction(async (tx) => {
        const baseId = await upsertBase(tx, ctx.serverId, worldId, at, {
          gameBaseId: event.baseId,
          ...event.location,
          poi: event.poi,
        })
        await tx
          .insert(baseAuth)
          .values({
            baseId,
            steamId: event.steamId,
            owner: event.owner,
            authorizedAt: at,
            eventId: id,
          })
          .onConflictDoNothing()
      })
    },

    'base.clear': async (ctx, event, at, id) => {
      const worldId = await world(ctx)
      await db.transaction(async (tx) => {
        const baseId = await upsertBase(
          tx,
          ctx.serverId,
          worldId,
          at,
          { gameBaseId: event.baseId, ...event.location, poi: event.poi },
          { clear: { reason: event.reason, at } }
        )
        await tx
          .update(baseAuth)
          .set({ removedAt: at, removeReason: event.reason })
          .where(and(eq(baseAuth.baseId, baseId), isNull(baseAuth.removedAt)))
        await tx
          .insert(baseClear)
          .values({ baseId, clearedAt: at, reason: event.reason, eventId: id })
          .onConflictDoNothing()
      })
    },

    reconcile: async (ctx) => {
      let worldId: string | null
      try {
        worldId = await world(ctx)
      } catch (err) {
        log.warn({ err, serverId: ctx.serverId }, 'could not read the world')
        return
      }
      const { bases } = await ctx.rcon.bases.list()
      const now = new Date()
      await db.transaction(async (tx) => {
        const listed = new Map<string, string[]>()
        for (const entry of bases) {
          const baseId = await upsertBase(
            tx,
            ctx.serverId,
            worldId,
            now,
            { gameBaseId: entry.baseId, ...entry.location, poi: entry.poi },
            { teamAllowed: entry.teamAllowed, active: entry.active }
          )
          listed.set(baseId, entry.authorized)
        }

        const open = await tx
          .select({
            id: baseAuth.id,
            baseId: baseAuth.baseId,
            steamId: baseAuth.steamId,
          })
          .from(baseAuth)
          .innerJoin(base, eq(base.id, baseAuth.baseId))
          .where(
            and(eq(base.serverId, ctx.serverId), isNull(baseAuth.removedAt))
          )
        const gone = open.filter((row) => {
          return !listed.get(row.baseId)?.includes(row.steamId)
        })
        if (gone.length > 0) {
          await closeAuths(
            tx,
            gone.map((row) => {
              return row.id
            }),
            now,
            'missing'
          )
        }

        const have = new Set(
          open.map((row) => {
            return `${row.baseId}:${row.steamId}`
          })
        )
        const missing = [...listed].flatMap(([baseId, authorized]) => {
          return authorized
            .map((steamId, index) => {
              return {
                baseId,
                steamId,
                owner: index === 0,
                authorizedAt: now,
                inferred: true,
              }
            })
            .filter((row) => {
              return !have.has(`${row.baseId}:${row.steamId}`)
            })
        })
        if (missing.length > 0) {
          await tx.insert(baseAuth).values(missing).onConflictDoNothing()
        }
      })
    },
  }
}
