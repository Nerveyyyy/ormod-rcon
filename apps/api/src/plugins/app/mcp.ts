import type { JsonSchemaType } from '@modelcontextprotocol/server'
import {
  createMcpHandler,
  fromJsonSchema,
  McpServer,
} from '@modelcontextprotocol/server'
import { MCP_SCOPE, requireMcpAuth } from '@ormod/auth'
import type { FastifyInstance, HTTPMethods } from 'fastify'
import fp from 'fastify-plugin'
import type { McpCaller } from '../../lib/mcp-caller.js'
import { mcpCaller, mcpResource } from '../../lib/mcp-caller.js'
import { version } from '../../lib/version.js'
import { toWebRequest } from '../../lib/web-request.js'

interface Operation {
  operationId?: string
  summary?: string
  parameters?: {
    name: string
    in: string
    required?: boolean
    schema: object
  }[]
  requestBody?: { content?: Record<string, { schema?: object }> }
}

interface Tool {
  name: string
  description?: string
  method: HTTPMethods
  path: string
  inputSchema: JsonSchemaType
}

type Claims = Parameters<Parameters<typeof requireMcpAuth>[1]>[1]

interface ToolInput {
  params?: Record<string, unknown>
  query?: Record<string, string>
  body?: unknown
}

// One tool per API operation with an operationId. Routes meant only for a
// person in the dashboard have none.
const toolsFrom = (fastify: FastifyInstance): Tool[] => {
  const tools: Tool[] = []
  const paths = (fastify.swagger().paths ?? {}) as Record<
    string,
    Record<string, Operation>
  >
  for (const [path, operations] of Object.entries(paths)) {
    for (const [method, operation] of Object.entries(operations)) {
      if (!operation.operationId) continue
      const properties: Record<string, object> = {}
      const required: string[] = []
      for (const [name, location] of [
        ['params', 'path'],
        ['query', 'query'],
      ] as const) {
        const fields = (operation.parameters ?? []).filter((p) => {
          return p.in === location
        })
        if (fields.length === 0) continue
        const names = fields
          .filter((p) => {
            return p.required
          })
          .map((p) => {
            return p.name
          })
        properties[name] = {
          type: 'object',
          properties: Object.fromEntries(
            fields.map((p) => {
              return [p.name, p.schema]
            })
          ),
          required: names,
        }
        if (names.length > 0) required.push(name)
      }
      const body = operation.requestBody?.content?.['application/json']?.schema
      if (body) {
        properties.body = body
        required.push('body')
      }
      tools.push({
        name: operation.operationId,
        description: operation.summary,
        method: method.toUpperCase() as HTTPMethods,
        path,
        inputSchema: { type: 'object', properties, required },
      })
    }
  }
  return tools
}

export default fp(
  async (fastify) => {
    const { MCP_ENABLED, PUBLIC_URL } = fastify.config
    if (!MCP_ENABLED) return
    const { auth } = fastify
    const resource = mcpResource(PUBLIC_URL)
    const metadataUrl = new URL(
      '/.well-known/oauth-protected-resource/mcp',
      PUBLIC_URL
    ).href

    // the OAuth discovery documents, which the auth plugins answer
    fastify.get(
      '/.well-known/*',
      { config: { public: true }, schema: { hide: true } },
      async (request, reply) => {
        return reply.send(await auth.handler(toWebRequest(request, PUBLIC_URL)))
      }
    )

    let tools: Tool[] = []
    fastify.addHook('onReady', async () => {
      tools = toolsFrom(fastify)
    })

    const handler = createMcpHandler(() => {
      const server = new McpServer({ name: 'ormod-rcon', version })
      for (const tool of tools) {
        server.registerTool(
          tool.name,
          {
            description: tool.description,
            inputSchema: fromJsonSchema<ToolInput>(tool.inputSchema),
          },
          async ({ params = {}, query, body }) => {
            const url = tool.path.replace(/\{(\w+)\}/g, (_, name: string) => {
              return encodeURIComponent(String(params[name]))
            })
            // the real route runs, so the gate checks the user's own role
            const res = await fastify.inject({
              method: tool.method,
              url,
              query,
              payload: body as object | undefined,
            })
            return {
              content: [{ type: 'text', text: res.body }],
              isError: res.statusCode >= 400,
            }
          }
        )
      }
      return server
    })

    // the token stays valid only while the dashboard session that consented to
    // it does, so signing out or changing the password cuts the client off
    const callerFor = async (claims: Claims): Promise<McpCaller | null> => {
      if (typeof claims.sid !== 'string' || typeof claims.sub !== 'string') {
        return null
      }
      const ctx = await auth.$context
      const session = await ctx.adapter.findOne<McpCaller['session']>({
        model: 'session',
        where: [
          { field: 'id', value: claims.sid },
          { field: 'userId', value: claims.sub },
        ],
      })
      if (!session || session.expiresAt <= new Date()) return null
      const user = await ctx.internalAdapter.findUserById(claims.sub)
      return user ? { user: user as McpCaller['user'], session } : null
    }

    fastify.route({
      method: ['GET', 'POST', 'DELETE'],
      url: '/mcp',
      config: { public: true },
      schema: { hide: true },
      handler: async (request, reply) => {
        const serve = requireMcpAuth(
          auth,
          async (webRequest, claims) => {
            const caller = await callerFor(claims)
            if (!caller) {
              return new Response(null, {
                status: 401,
                headers: {
                  'www-authenticate': `Bearer error="invalid_token", resource_metadata="${metadataUrl}"`,
                },
              })
            }
            return mcpCaller.run(caller, () => {
              return handler.fetch(webRequest, { parsedBody: request.body })
            })
          },
          { resource, requiredScopes: [MCP_SCOPE] }
        )
        return reply.send(await serve(toWebRequest(request, PUBLIC_URL)))
      },
    })
  },
  {
    name: 'mcp',
    dependencies: [
      '@fastify/env',
      '@fastify/swagger',
      'auth',
      'request-pipeline',
    ],
  }
)
