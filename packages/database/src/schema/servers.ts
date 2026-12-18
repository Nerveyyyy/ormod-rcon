import { randomUUIDv7 } from 'node:crypto'
import { sql } from 'drizzle-orm'
import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { member, organization } from './auth.js'

// Timestamps keep millisecond precision so a list cursor, which carries a JS
// Date, matches the stored value exactly.
export const server = pgTable(
  'server',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(
        () => {
          return organization.id
        },
        { onDelete: 'cascade' }
      ),
    name: text('name').notNull(),
    host: text('host').notNull(),
    port: integer('port').notNull(),
    password: text('password').notNull(),
    secure: boolean('secure').default(false).notNull(),
    enabled: boolean('enabled').default(true).notNull(),
    reportedName: text('reported_name'),
    reportedVersion: text('reported_version'),
    maxPlayers: integer('max_players'),
    createdAt: timestamp('created_at', { precision: 3 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { precision: 3 })
      .defaultNow()
      .$onUpdate(() => {
        return new Date()
      })
      .notNull(),
  },
  (table) => {
    return [unique().on(table.organizationId, table.host, table.port)]
  }
)

export const gapCauseEnum = pgEnum('gap_cause', [
  'socket_drop',
  'shutdown_event',
  'auth_failed',
])

export const connectionGap = pgTable(
  'connection_gap',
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
    startedAt: timestamp('started_at', { precision: 3 }).notNull(),
    endedAt: timestamp('ended_at', { precision: 3 }),
    cause: gapCauseEnum('cause').notNull(),
  },
  (table) => {
    return [
      uniqueIndex('connection_gap_open_uidx')
        .on(table.serverId)
        .where(sql`${table.endedAt} is null`),
    ]
  }
)

export const serverRoleEnum = pgEnum('server_role', [
  'viewer',
  'moderator',
  'manager',
])

export const serverAccess = pgTable(
  'server_access',
  {
    id: text('id').primaryKey().$defaultFn(randomUUIDv7),
    memberId: text('member_id')
      .notNull()
      .references(
        () => {
          return member.id
        },
        { onDelete: 'cascade' }
      ),
    // null is every server, current and future
    serverId: text('server_id').references(
      () => {
        return server.id
      },
      { onDelete: 'cascade' }
    ),
    role: serverRoleEnum('role').notNull(),
    createdAt: timestamp('created_at', { precision: 3 }).defaultNow().notNull(),
  },
  (table) => {
    return [unique().on(table.memberId, table.serverId).nullsNotDistinct()]
  }
)

// a row only when the game day, weather or version differs from the last one
export const serverState = pgTable(
  'server_state',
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
    recordedAt: timestamp('recorded_at', { precision: 3 }).notNull(),
    // null from a game build that does not send it
    day: integer('day'),
    weather: text('weather'),
    version: text('version'),
  },
  (table) => {
    return [
      index('server_state_server_idx').on(table.serverId, table.recordedAt),
    ]
  }
)
