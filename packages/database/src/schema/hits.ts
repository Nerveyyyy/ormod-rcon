import { randomUUIDv7 } from 'node:crypto'
import {
  bigint,
  boolean,
  index,
  pgTable,
  real,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core'
import { server } from './servers.js'

export const playerHit = pgTable(
  'player_hit',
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
    occurredAt: timestamp('occurred_at', { precision: 3 }).notNull(),
    eventId: text('event_id'),
    bulletId: bigint('bullet_id', { mode: 'number' }),
    shooterSteamId: text('shooter_steam_id'),
    shooter: text('shooter'),
    weapon: text('weapon'),
    shooterX: real('shooter_x'),
    shooterY: real('shooter_y'),
    shooterZ: real('shooter_z'),
    shooterLookX: real('shooter_look_x'),
    shooterLookY: real('shooter_look_y'),
    shooterLookZ: real('shooter_look_z'),
    targetSteamId: text('target_steam_id'),
    target: text('target'),
    targetX: real('target_x'),
    targetY: real('target_y'),
    targetZ: real('target_z'),
    hitLocation: text('hit_location'),
    bulletType: text('bullet_type'),
    distance: real('distance').notNull(),
    penetration: real('penetration').notNull(),
    oldHp: real('old_hp').notNull(),
    newHp: real('new_hp').notNull(),
    inferred: boolean('inferred').default(false).notNull(),
  },
  (table) => {
    return [
      unique().on(table.serverId, table.eventId),
      index('player_hit_server_occurred_idx').on(
        table.serverId,
        table.occurredAt
      ),
      index('player_hit_shooter_steam_id_idx').on(table.shooterSteamId),
      index('player_hit_target_steam_id_idx').on(table.targetSteamId),
    ]
  }
)
