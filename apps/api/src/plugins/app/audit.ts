import { auditLog } from '@ormod/database'
import fp from 'fastify-plugin'
import { mcpCaller } from '../../lib/mcp-caller.js'

declare module 'fastify' {
  interface FastifyContextConfig {
    // action is `<resource>.<verb>`. target and label name the field that
    // holds the target id and its display name, read from the params, then
    // the body, then the response
    audit?: { action: string; target?: string; label?: string }
  }
  interface FastifyRequest {
    auditPayload: unknown
  }
}

const SECRET_FIELDS = new Set([
  'password',
  'url',
  'token',
  'secret',
  'apikey',
  'key',
])

export const redact = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(redact)
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.entries(value).map(([key, field]) => {
      return [
        key,
        SECRET_FIELDS.has(key.toLowerCase()) ? '[redacted]' : redact(field),
      ]
    })
  )
}

const asRecord = (value: unknown): Record<string, unknown> => {
  return value !== null && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : {}
}

export default fp(
  async (fastify) => {
    fastify.decorateRequest('auditPayload', null)

    fastify.addHook('preSerialization', async (request, _reply, payload) => {
      request.auditPayload = payload
      return payload
    })

    fastify.addHook('onResponse', async (request, reply) => {
      const config = request.routeOptions.config.audit
      const { user, organizationId } = request
      if (!config || !user || !organizationId) return
      if (reply.statusCode < 200 || reply.statusCode > 299) return

      const params = asRecord(request.params)
      const body = asRecord(request.body)
      const payload = asRecord(request.auditPayload)
      const read = (field?: string): string | null => {
        const value = field
          ? (params[field] ?? body[field] ?? payload[field])
          : undefined
        return value === undefined ? null : String(value)
      }
      const viaMcp = mcpCaller.getStore() !== undefined
      const serverId = (params.serverId as string | undefined) ?? null

      try {
        const [row] = await fastify.db
          .insert(auditLog)
          .values({
            organizationId,
            actorType: viaMcp ? 'mcp' : 'user',
            actorId: user.id,
            actorLabel: user.name || user.email,
            channel: viaMcp ? 'mcp' : 'web',
            serverId,
            action: config.action,
            target: read(config.target),
            targetLabel: read(config.label),
            details: redact({ ...params, ...body }),
            ip: request.ip,
            userAgent: request.headers['user-agent'] ?? null,
          })
          .returning()
        if (serverId) {
          fastify.live.emit('record', {
            topic: 'panel_audit',
            serverId,
            organizationId,
            data: row!,
          })
        }
      } catch (err) {
        request.log.error(
          { err, action: config.action },
          'could not write audit row'
        )
      }
    })
  },
  { name: 'audit', dependencies: ['database', 'request-pipeline', 'rcon'] }
)
