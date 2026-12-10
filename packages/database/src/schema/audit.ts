import { randomUUIDv7 } from 'node:crypto'
import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core'
import { organization } from './auth.js'
import { server } from './servers.js'

export type ActorType = 'user' | 'schedule' | 'mcp' | 'system'
export type AuditChannel = 'web' | 'mcp'
export type GameAuditKind =
  | 'kick'
  | 'ban'
  | 'unban'
  | 'permission_change'
  | 'command_executed'
  | 'setting_change'
  | 'restart'

export const auditLog = pgTable(
  'audit_log',
  {
    id: text('id').primaryKey().$defaultFn(randomUUIDv7),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    actorType: text('actor_type').$type<ActorType>().notNull(),
    actorId: text('actor_id'),
    actorLabel: text('actor_label').notNull(),
    channel: text('channel').$type<AuditChannel>(),
    serverId: text('server_id').references(() => server.id, {
      onDelete: 'set null',
    }),
    action: text('action').notNull(),
    target: text('target'),
    targetLabel: text('target_label'),
    details: jsonb('details'),
    ip: text('ip'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { precision: 3 }).defaultNow().notNull(),
  },
  (table) => [
    index('audit_log_org_created_idx').on(
      table.organizationId,
      table.createdAt
    ),
    index('audit_log_server_created_idx').on(table.serverId, table.createdAt),
  ]
)

export const gameAudit = pgTable(
  'game_audit',
  {
    id: text('id').primaryKey().$defaultFn(randomUUIDv7),
    serverId: text('server_id')
      .notNull()
      .references(() => server.id, { onDelete: 'cascade' }),
    occurredAt: timestamp('occurred_at', { precision: 3 }).notNull(),
    eventId: text('event_id'),
    steamId: text('steam_id'),
    kind: text('kind').$type<GameAuditKind>().notNull(),
    reason: text('reason'),
    permission: text('permission'),
    command: text('command'),
    setting: text('setting'),
    value: text('value'),
    auditLogId: text('audit_log_id').references(() => auditLog.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    unique().on(table.serverId, table.eventId),
    index('game_audit_server_occurred_idx').on(
      table.serverId,
      table.occurredAt
    ),
  ]
)
