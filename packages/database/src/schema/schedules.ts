import { randomUUIDv7 } from 'node:crypto'
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'
import { organization, user } from './auth.js'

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
  action: text('action').notNull(),
  params: jsonb('params').notNull(),
  pattern: text('pattern'),
  everyMs: integer('every_ms'),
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
