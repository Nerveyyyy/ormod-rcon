import { randomUUIDv7 } from 'node:crypto'
import {
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core'
import { organization } from './auth.js'
import { server } from './servers.js'

export const actorTypeEnum = pgEnum('actor_type', [
  'user',
  'schedule',
  'mcp',
  'system',
])
export const auditChannelEnum = pgEnum('audit_channel', ['web', 'mcp'])
export const gameAuditKindEnum = pgEnum('game_audit_kind', [
  'kick',
  'ban',
  'unban',
  'permission_change',
  'command_executed',
  'setting_change',
  'restart',
])

export const auditLog = pgTable(
  'audit_log',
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
    actorType: actorTypeEnum('actor_type').notNull(),
    actorId: text('actor_id'),
    actorLabel: text('actor_label').notNull(),
    channel: auditChannelEnum('channel'),
    serverId: text('server_id'),
    action: text('action').notNull(),
    target: text('target'),
    targetLabel: text('target_label'),
    details: jsonb('details'),
    ip: text('ip'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { precision: 3 }).defaultNow().notNull(),
  },
  (table) => {
    return [
      index('audit_log_org_created_idx').on(
        table.organizationId,
        table.createdAt
      ),
      index('audit_log_server_created_idx').on(table.serverId, table.createdAt),
    ]
  }
)

export const gameAudit = pgTable(
  'game_audit',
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
    occurredAt: timestamp('occurred_at', { precision: 3 }).notNull(),
    eventId: text('event_id'),
    steamId: text('steam_id'),
    kind: gameAuditKindEnum('kind').notNull(),
    reason: text('reason'),
    permission: text('permission'),
    command: text('command'),
    setting: text('setting'),
    value: text('value'),
    auditLogId: text('audit_log_id').references(
      () => {
        return auditLog.id
      },
      {
        onDelete: 'set null',
      }
    ),
  },
  (table) => {
    return [
      unique().on(table.serverId, table.eventId),
      index('game_audit_server_occurred_idx').on(
        table.serverId,
        table.occurredAt
      ),
    ]
  }
)
