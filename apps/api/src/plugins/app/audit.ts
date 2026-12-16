import fp from 'fastify-plugin'
import { recordAudit } from '#lib/audit.js'
import { mcpCaller } from '#lib/mcp-caller.js'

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

const asRecord = (value: unknown): Record<string, unknown> => {
  return value !== null && typeof value === 'object' && !Buffer.isBuffer(value)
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
        await recordAudit(fastify.db, fastify.live, {
          organizationId,
          actorType: viaMcp ? 'mcp' : 'user',
          actorId: user.id,
          actorLabel: user.name || user.email,
          channel: viaMcp ? 'mcp' : 'web',
          serverId,
          action: config.action,
          target: read(config.target),
          targetLabel: read(config.label),
          details: { ...params, ...body },
          ip: request.ip,
          userAgent: request.headers['user-agent'] ?? null,
        })
      } catch (err) {
        request.log.error(
          { err, action: config.action },
          'could not write audit row'
        )
      }
    })
  },
  { name: 'audit', dependencies: ['database', 'rcon', 'request-pipeline'] }
)
