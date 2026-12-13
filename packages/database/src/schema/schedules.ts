import { randomUUIDv7 } from 'node:crypto'
import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'
import { organization, user } from './auth.js'

export const scheduleActionEnum = pgEnum('schedule_action', [
  'announce',
  'set_time',
  'set_weather',
  'respawn_loot',
  'update_settings',
  'shutdown',
  'message_player',
  'kick_player',
  'teleport_player',
  'add_to_whitelist',
  'remove_from_whitelist',
  'set_admin',
  'remove_admin',
])

export const schedule = pgTable('schedule', {
  id: text('id').primaryKey().$defaultFn(randomUUIDv7),
  organizationId: text('organization_id')
    .notNull()
    .references(
      () => {
        return organization.id
      },
      { onDelete: 'cascade' }
    ),
  name: text('name').notNull(),
  enabled: boolean('enabled').default(true).notNull(),
  action: scheduleActionEnum('action').notNull(),
  params: jsonb('params').notNull(),
  // empty means every server of the community
  serverIds: text('server_ids').array().default([]).notNull(),
  pattern: text('pattern'),
  everyMs: integer('every_ms'),
  runAt: timestamp('run_at', { precision: 3 }),
  tz: text('tz'),
  createdByUserId: text('created_by_user_id').references(
    () => {
      return user.id
    },
    {
      onDelete: 'set null',
    }
  ),
  createdAt: timestamp('created_at', { precision: 3 }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { precision: 3 })
    .defaultNow()
    .$onUpdate(() => {
      return new Date()
    })
    .notNull(),
})
