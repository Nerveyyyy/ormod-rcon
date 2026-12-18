import { randomUUIDv7 } from 'node:crypto'
import { sql } from 'drizzle-orm'
import {
  boolean,
  index,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { user } from './auth.js'
import { server } from './servers.js'

export const muteSourceEnum = pgEnum('mute_source', ['panel', 'game'])

export const playerMute = pgTable(
  'player_mute',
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
    mutedAt: timestamp('muted_at', { precision: 3 }).defaultNow().notNull(),
    unmutedAt: timestamp('unmuted_at', { precision: 3 }),
    reason: text('reason'),
    unmutePending: boolean('unmute_pending').notNull().default(false),
    source: muteSourceEnum('source').notNull(),
    mutedByUserId: text('muted_by_user_id').references(
      () => {
        return user.id
      },
      { onDelete: 'set null' }
    ),
    unmutedByUserId: text('unmuted_by_user_id').references(
      () => {
        return user.id
      },
      { onDelete: 'set null' }
    ),
  },
  (table) => {
    return [
      uniqueIndex('player_mute_open_idx')
        .on(table.serverId, table.steamId)
        .where(sql`${table.unmutedAt} is null`),
      index('player_mute_steam_idx').on(table.steamId),
    ]
  }
)
