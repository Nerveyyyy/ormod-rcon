import { boolean, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import { organization } from './auth.js'

export const organizationSettings = pgTable('organization_settings', {
  organizationId: text('organization_id')
    .primaryKey()
    .references(
      () => {
        return organization.id
      },
      { onDelete: 'cascade' }
    ),
  newAccountDays: integer('new_account_days').notNull(),
  alertCount: integer('alert_count').notNull(),
  alertWindowDays: integer('alert_window_days').notNull(),
  watchIntervalMinutes: integer('watch_interval_minutes').default(15).notNull(),
  positionIntervalSeconds: integer('position_interval_seconds')
    .default(10)
    .notNull(),
  requireSecondFactor: boolean('require_second_factor')
    .default(false)
    .notNull(),
  updatedAt: timestamp('updated_at', { precision: 3 })
    .defaultNow()
    .$onUpdate(() => {
      return new Date()
    })
    .notNull(),
})
