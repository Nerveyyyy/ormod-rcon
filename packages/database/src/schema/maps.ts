import {
  customType,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'
import { organization } from './auth.js'

const bytea = customType<{ data: Buffer }>({
  dataType() {
    return 'bytea'
  },
})

export const worldMap = pgTable(
  'world_map',
  {
    organizationId: text('organization_id')
      .notNull()
      .references(
        () => {
          return organization.id
        },
        { onDelete: 'cascade' }
      ),
    seed: text('seed').notNull(),
    gameVersion: text('game_version').notNull(),
    // the gzip exactly as uploaded
    data: bytea('data').notNull(),
    uploadedAt: timestamp('uploaded_at', { precision: 3 }).notNull(),
  },
  (table) => {
    return [primaryKey({ columns: [table.organizationId, table.seed] })]
  }
)
