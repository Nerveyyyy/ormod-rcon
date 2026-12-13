import { randomUUIDv7 } from 'node:crypto'
import { sql } from 'drizzle-orm'
import {
  boolean,
  index,
  pgTable,
  real,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core'
import { server } from './servers.js'

export const chatMessage = pgTable(
  'chat_message',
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
    eventId: text('event_id').notNull(),
    steamId: text('steam_id').notNull(),
    name: text('name').notNull(),
    channel: text('channel').notNull(),
    message: text('message').notNull(),
  },
  (table) => {
    return [
      unique().on(table.serverId, table.eventId),
      index('chat_message_server_occurred_idx').on(
        table.serverId,
        table.occurredAt
      ),
      index('chat_message_message_trgm_idx').using(
        'gin',
        sql`${table.message} gin_trgm_ops`
      ),
    ]
  }
)

export const playerDeath = pgTable(
  'player_death',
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
    eventId: text('event_id').notNull(),
    steamId: text('steam_id').notNull(),
    killerSteamId: text('killer_steam_id'),
    killerName: text('killer_name'),
    killer: text('killer'),
    weapon: text('weapon'),
    cause: text('cause').notNull(),
    distance: real('distance'),
    headshot: boolean('headshot').default(false).notNull(),
    x: real('x').notNull(),
    y: real('y').notNull(),
    z: real('z').notNull(),
  },
  (table) => {
    return [
      unique().on(table.serverId, table.eventId),
      index('player_death_server_occurred_idx').on(
        table.serverId,
        table.occurredAt
      ),
      index('player_death_distance_idx').on(table.distance),
    ]
  }
)

export const anticheatAlert = pgTable(
  'anticheat_alert',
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
    eventId: text('event_id').notNull(),
    steamId: text('steam_id').notNull(),
    violation: text('violation').notNull(),
    x: real('x').notNull(),
    y: real('y').notNull(),
    z: real('z').notNull(),
  },
  (table) => {
    return [
      unique().on(table.serverId, table.eventId),
      index('anticheat_alert_server_occurred_idx').on(
        table.serverId,
        table.occurredAt
      ),
    ]
  }
)
