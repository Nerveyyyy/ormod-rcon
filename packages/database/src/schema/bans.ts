import { randomUUIDv7 } from 'node:crypto'
import { sql } from 'drizzle-orm'
import {
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { organization, user } from './auth.js'
import { server } from './servers.js'

export const banTypeEnum = pgEnum('ban_type', ['player', 'ip'])
export const banScopeEnum = pgEnum('ban_scope', ['all', 'servers'])
export const banSourceEnum = pgEnum('ban_source', ['panel', 'game'])

export const ban = pgTable(
  'ban',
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
    type: banTypeEnum('type').notNull(),
    steamId: text('steam_id'),
    ip: text('ip'),
    reason: text('reason').notNull(),
    scope: banScopeEnum('scope').notNull(),
    source: banSourceEnum('source').notNull(),
    createdByUserId: text('created_by_user_id').references(
      () => {
        return user.id
      },
      {
        onDelete: 'set null',
      }
    ),
    expiresAt: timestamp('expires_at', { precision: 3 }),
    liftedAt: timestamp('lifted_at', { precision: 3 }),
    liftedByUserId: text('lifted_by_user_id').references(
      () => {
        return user.id
      },
      {
        onDelete: 'set null',
      }
    ),
    liftReason: text('lift_reason'),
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
      index('ban_org_steam_active_idx')
        .on(table.organizationId, table.steamId)
        .where(sql`${table.liftedAt} is null`),
    ]
  }
)

export const banServer = pgTable(
  'ban_server',
  {
    id: text('id').primaryKey().$defaultFn(randomUUIDv7),
    banId: text('ban_id')
      .notNull()
      .references(
        () => {
          return ban.id
        },
        { onDelete: 'cascade' }
      ),
    serverId: text('server_id')
      .notNull()
      .references(
        () => {
          return server.id
        },
        { onDelete: 'cascade' }
      ),
    steamId: text('steam_id').notNull(),
    reason: text('reason').notNull(),
    source: banSourceEnum('source').notNull(),
    bannedAt: timestamp('banned_at', { precision: 3 }).defaultNow().notNull(),
    bannedByUserId: text('banned_by_user_id').references(
      () => {
        return user.id
      },
      { onDelete: 'set null' }
    ),
    liftedAt: timestamp('lifted_at', { precision: 3 }),
    liftedByUserId: text('lifted_by_user_id').references(
      () => {
        return user.id
      },
      { onDelete: 'set null' }
    ),
    liftSource: banSourceEnum('lift_source'),
    liftReason: text('lift_reason'),
  },
  (table) => {
    return [
      index('ban_server_ban_idx').on(table.banId),
      uniqueIndex('ban_server_active_idx')
        .on(table.serverId, table.steamId)
        .where(sql`${table.liftedAt} is null`),
    ]
  }
)
