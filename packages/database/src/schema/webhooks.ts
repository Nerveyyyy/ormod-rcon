import { randomUUIDv7 } from 'node:crypto'
import {
  boolean,
  integer,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'
import { organization } from './auth.js'

export const webhookKindEnum = pgEnum('webhook_kind', ['event', 'performance'])

export const webhookRule = pgTable('webhook_rule', {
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
  url: text('url').notNull(),
  kind: webhookKindEnum('kind').notNull(),
  events: text('events').array().default([]).notNull(),
  serverIds: text('server_ids').array().default([]).notNull(),
  chatRegex: text('chat_regex'),
  minFps: real('min_fps'),
  forSeconds: integer('for_seconds'),
  createdAt: timestamp('created_at', { precision: 3 }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { precision: 3 })
    .defaultNow()
    .$onUpdate(() => {
      return new Date()
    })
    .notNull(),
})
