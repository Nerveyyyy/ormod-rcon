import type { DbClient } from '@ormod/database'
import { auditLog } from '@ormod/database'
import type { Live } from '../rcon/live.js'

const SECRET_FIELDS = new Set([
  'password',
  'url',
  'token',
  'secret',
  'apikey',
  'key',
])

const isSecret = (key: string): boolean => {
  const name = key.toLowerCase()
  return SECRET_FIELDS.has(name) || name.includes('password')
}

export const redact = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(redact)
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.entries(value).map(([key, field]) => {
      return [key, isSecret(key) ? '[redacted]' : redact(field)]
    })
  )
}

export const recordAudit = async (
  db: DbClient,
  live: Live,
  values: typeof auditLog.$inferInsert
): Promise<void> => {
  const [row] = await db
    .insert(auditLog)
    .values({ ...values, details: redact(values.details) })
    .returning()
  if (row!.serverId) {
    live.emit('record', {
      topic: 'panel_audit',
      serverId: row!.serverId,
      organizationId: row!.organizationId,
      data: row!,
    })
  }
}
