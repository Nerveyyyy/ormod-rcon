import {
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'
import { organization } from './auth.js'
import { server } from './servers.js'

export const gamePermissionEnum = pgEnum('game_permission', [
  'operator',
  'admin',
  'server',
])

export const communityAdmin = pgTable(
  'community_admin',
  {
    organizationId: text('organization_id')
      .notNull()
      .references(
        () => {
          return organization.id
        },
        { onDelete: 'cascade' }
      ),
    steamId: text('steam_id').notNull(),
    permission: gamePermissionEnum('permission').notNull(),
    createdAt: timestamp('created_at', { precision: 3 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { precision: 3 })
      .defaultNow()
      .$onUpdate(() => {
        return new Date()
      })
      .notNull(),
  },
  (table) => {
    return [primaryKey({ columns: [table.organizationId, table.steamId] })]
  }
)

// a null permission means this person must not be an admin on the server
export const serverAdminOverride = pgTable(
  'server_admin_override',
  {
    serverId: text('server_id')
      .notNull()
      .references(
        () => {
          return server.id
        },
        { onDelete: 'cascade' }
      ),
    steamId: text('steam_id').notNull(),
    permission: gamePermissionEnum('permission'),
    createdAt: timestamp('created_at', { precision: 3 }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { precision: 3 })
      .defaultNow()
      .$onUpdate(() => {
        return new Date()
      })
      .notNull(),
  },
  (table) => {
    return [primaryKey({ columns: [table.serverId, table.steamId] })]
  }
)
