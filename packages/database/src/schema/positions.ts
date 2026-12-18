import { randomUUIDv7 } from 'node:crypto'
import {
  bigint,
  index,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core'
import { server } from './servers.js'

export const serverWorld = pgTable(
  'server_world',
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
    seed: text('seed').notNull(),
    wipedAt: timestamp('wiped_at', { precision: 3 }).notNull(),
    firstSeenAt: timestamp('first_seen_at', { precision: 3 }).notNull(),
  },
  (table) => {
    return [unique().on(table.serverId, table.seed, table.wipedAt)]
  }
)

// the arrays are parallel, one entry per player, positions in whole metres
export const playerPosition = pgTable(
  'player_position',
  {
    serverId: text('server_id')
      .notNull()
      .references(
        () => {
          return server.id
        },
        { onDelete: 'cascade' }
      ),
    recordedAt: timestamp('recorded_at', { precision: 3 }).notNull(),
    worldId: text('world_id').references(
      () => {
        return serverWorld.id
      },
      { onDelete: 'cascade' }
    ),
    steamIds: bigint('steam_ids', { mode: 'bigint' }).array().notNull(),
    x: smallint('x').array().notNull(),
    y: smallint('y').array().notNull(),
    z: smallint('z').array().notNull(),
    px: real('px').array(),
    py: real('py').array(),
    pz: real('pz').array(),
    lookX: real('look_x').array(),
    lookY: real('look_y').array(),
    lookZ: real('look_z').array(),
    vehicleIds: bigint('vehicle_ids', { mode: 'number' }).array(),
  },
  (table) => {
    return [
      primaryKey({ columns: [table.serverId, table.recordedAt] }),
      index('player_position_world_idx').on(table.worldId),
    ]
  }
)
