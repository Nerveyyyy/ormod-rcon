import { randomUUIDv7 } from 'node:crypto'
import { sql } from 'drizzle-orm'
import {
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { server } from './servers.js'

export const playerTeam = pgTable(
  'player_team',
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
    eventId: text('event_id'),
    leaderSteamId: text('leader_steam_id').notNull(),
    createdAt: timestamp('created_at', { precision: 3 }).notNull(),
    disbandedAt: timestamp('disbanded_at', { precision: 3 }),
    inferred: boolean('inferred').default(false).notNull(),
  },
  (table) => {
    return [
      unique().on(table.serverId, table.eventId),
      uniqueIndex('player_team_open_uidx')
        .on(table.serverId, table.leaderSteamId)
        .where(sql`${table.disbandedAt} is null`),
    ]
  }
)

export const playerTeamMember = pgTable(
  'player_team_member',
  {
    id: text('id').primaryKey().$defaultFn(randomUUIDv7),
    teamId: text('team_id')
      .notNull()
      .references(
        () => {
          return playerTeam.id
        },
        { onDelete: 'cascade' }
      ),
    steamId: text('steam_id').notNull(),
    // only known from a reconcile
    name: text('name'),
    // the member's radio frequency from the last team event that carried one
    frequency: text('frequency'),
    joinedAt: timestamp('joined_at', { precision: 3 }).notNull(),
    leftAt: timestamp('left_at', { precision: 3 }),
    inferred: boolean('inferred').default(false).notNull(),
  },
  (table) => {
    return [
      uniqueIndex('player_team_member_open_uidx')
        .on(table.teamId, table.steamId)
        .where(sql`${table.leftAt} is null`),
      index('player_team_member_team_idx').on(table.teamId),
      index('player_team_member_steam_idx').on(table.steamId),
    ]
  }
)
