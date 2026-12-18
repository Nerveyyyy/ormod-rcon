import { randomUUIDv7 } from 'node:crypto'
import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  index,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { serverWorld } from './positions.js'
import { server } from './servers.js'

export const baseRemovalEnum = pgEnum('base_removal', [
  'cleared',
  'destroyed',
  'missing',
])

// game base ids repeat across wipes, so the world is part of the key
export const base = pgTable(
  'base',
  {
    id: text('id').primaryKey().$defaultFn(randomUUIDv7),
    serverId: text('server_id')
      .notNull()
      .references(
        () => {
          return server.id
        },
        { onDelete: 'cascade' }
      ),
    worldId: text('world_id').references(
      () => {
        return serverWorld.id
      },
      { onDelete: 'cascade' }
    ),
    gameBaseId: bigint('game_base_id', { mode: 'number' }).notNull(),
    x: real('x').notNull(),
    y: real('y').notNull(),
    z: real('z').notNull(),
    poi: boolean('poi').notNull(),
    // both only known from getbases
    teamAllowed: boolean('team_allowed'),
    active: boolean('active'),
    firstSeenAt: timestamp('first_seen_at', { precision: 3 }).notNull(),
    lastSeenAt: timestamp('last_seen_at', { precision: 3 }).notNull(),
    clearedAt: timestamp('cleared_at', { precision: 3 }),
    clearReason: baseRemovalEnum('clear_reason'),
  },
  (table) => {
    return [
      unique()
        .on(table.serverId, table.worldId, table.gameBaseId)
        .nullsNotDistinct(),
    ]
  }
)

export const baseAuth = pgTable(
  'base_auth',
  {
    id: text('id').primaryKey().$defaultFn(randomUUIDv7),
    baseId: text('base_id')
      .notNull()
      .references(
        () => {
          return base.id
        },
        { onDelete: 'cascade' }
      ),
    steamId: text('steam_id').notNull(),
    owner: boolean('owner').default(false).notNull(),
    authorizedAt: timestamp('authorized_at', { precision: 3 }).notNull(),
    removedAt: timestamp('removed_at', { precision: 3 }),
    removeReason: baseRemovalEnum('remove_reason'),
    eventId: text('event_id'),
    inferred: boolean('inferred').default(false).notNull(),
  },
  (table) => {
    return [
      unique().on(table.baseId, table.eventId),
      uniqueIndex('base_auth_open_idx')
        .on(table.baseId, table.steamId)
        .where(sql`${table.removedAt} is null`),
      index('base_auth_steam_id_idx').on(table.steamId),
    ]
  }
)

// one row per clear event, so the history survives a reopened base
export const baseClear = pgTable(
  'base_clear',
  {
    id: text('id').primaryKey().$defaultFn(randomUUIDv7),
    baseId: text('base_id')
      .notNull()
      .references(
        () => {
          return base.id
        },
        { onDelete: 'cascade' }
      ),
    clearedAt: timestamp('cleared_at', { precision: 3 }).notNull(),
    reason: baseRemovalEnum('reason').notNull(),
    eventId: text('event_id'),
  },
  (table) => {
    return [unique().on(table.baseId, table.eventId)]
  }
)
