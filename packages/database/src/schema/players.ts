import { randomUUIDv7 } from 'node:crypto'
import { sql } from 'drizzle-orm'
import {
  boolean,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { organization, user } from './auth.js'
import { server } from './servers.js'

export const snapshotKindEnum = pgEnum('snapshot_kind', [
  'playerdata',
  // old rows only, hits replaced it
  'combatlog',
  'inventory',
  // unused, kept because postgres cannot drop an enum value in place
  'party',
])

export const player = pgTable(
  'player',
  {
    id: text('id').primaryKey().$defaultFn(randomUUIDv7),
    organizationId: text('organization_id')
      .notNull()
      .references(
        () => {
          return organization.id
        },
        { onDelete: 'cascade' }
      ),
    steamId: text('steam_id').notNull(),
    name: text('name').notNull(),
    firstSeenAt: timestamp('first_seen_at', { precision: 3 }).notNull(),
    lastSeenAt: timestamp('last_seen_at', { precision: 3 }).notNull(),
  },
  (table) => {
    return [unique().on(table.organizationId, table.steamId)]
  }
)

export const playerSession = pgTable(
  'player_session',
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
    steamId: text('steam_id').notNull(),
    eventId: text('event_id'),
    joinedAt: timestamp('joined_at', { precision: 3 }).notNull(),
    leftAt: timestamp('left_at', { precision: 3 }),
    name: text('name').notNull(),
    ip: text('ip'),
    leaveReason: text('leave_reason'),
    ownerSteamId: text('owner_steam_id'),
    inferred: boolean('inferred').default(false).notNull(),
  },
  (table) => {
    return [
      unique().on(table.serverId, table.eventId),
      uniqueIndex('player_session_open_uidx')
        .on(table.serverId, table.steamId)
        .where(sql`${table.leftAt} is null`),
      index('player_session_server_joined_idx').on(
        table.serverId,
        table.joinedAt
      ),
      index('player_session_steam_idx').on(table.steamId),
    ]
  }
)

export const playerNote = pgTable(
  'player_note',
  {
    id: text('id').primaryKey().$defaultFn(randomUUIDv7),
    organizationId: text('organization_id')
      .notNull()
      .references(
        () => {
          return organization.id
        },
        { onDelete: 'cascade' }
      ),
    steamId: text('steam_id').notNull(),
    authorUserId: text('author_user_id').references(
      () => {
        return user.id
      },
      {
        onDelete: 'set null',
      }
    ),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { precision: 3 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { precision: 3 })
      .defaultNow()
      .$onUpdate(() => {
        return new Date()
      })
      .notNull(),
  },
  (table) => {
    return [
      index('player_note_org_steam_idx').on(
        table.organizationId,
        table.steamId
      ),
    ]
  }
)

export const watchedPlayer = pgTable(
  'watched_player',
  {
    id: text('id').primaryKey().$defaultFn(randomUUIDv7),
    organizationId: text('organization_id')
      .notNull()
      .references(
        () => {
          return organization.id
        },
        { onDelete: 'cascade' }
      ),
    steamId: text('steam_id').notNull(),
    reason: text('reason').notNull(),
    addedByUserId: text('added_by_user_id').references(
      () => {
        return user.id
      },
      {
        onDelete: 'set null',
      }
    ),
    // empty means every server of the community
    serverIds: text('server_ids').array().default([]).notNull(),
    createdAt: timestamp('created_at', { precision: 3 }).defaultNow().notNull(),
  },
  (table) => {
    return [unique().on(table.organizationId, table.steamId)]
  }
)

export const playerSnapshot = pgTable(
  'player_snapshot',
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
    steamId: text('steam_id').notNull(),
    kind: snapshotKindEnum('kind').notNull(),
    data: jsonb('data').notNull(),
    requestedByUserId: text('requested_by_user_id').references(
      () => {
        return user.id
      },
      {
        onDelete: 'set null',
      }
    ),
    // taken by the watch timer, not on request
    polled: boolean('polled').default(false).notNull(),
    createdAt: timestamp('created_at', { precision: 3 }).defaultNow().notNull(),
  },
  (table) => {
    return [
      index('player_snapshot_server_steam_created_idx').on(
        table.serverId,
        table.steamId,
        table.createdAt
      ),
    ]
  }
)
