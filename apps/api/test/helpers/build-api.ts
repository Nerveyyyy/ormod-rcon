import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import autoload from '@fastify/autoload'
import rateLimit from '@fastify/rate-limit'
import sensible from '@fastify/sensible'
import swagger from '@fastify/swagger'
import swaggerUi from '@fastify/swagger-ui'
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
} from '@fastify/type-provider-zod'
import Fastify, { type FastifyInstance, type RouteOptions } from 'fastify'
import fp from 'fastify-plugin'
import { defaultOrigin } from './default-origin.js'
import { errorHandler } from '../../src/lib/error-handler.js'
import auth from '../../src/plugins/app/auth.js'
import requestPipeline from '../../src/plugins/app/request-pipeline.js'
import requestContext, {
  autoConfig as requestContextConfig,
} from '../../src/plugins/external/request-context.js'
import { rateLimitOptions } from '../../src/plugins/external/rate-limit.js'
import { autoConfig as swaggerUiConfig } from '../../src/plugins/external/swagger-ui.js'

const routesDir = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../src/routes'
)

export interface BuildOptions {
  db?: unknown
  docs?: boolean
  // set false to send cookie writes with no Origin header
  defaultOrigin?: boolean
  // sees every route, the real ones included
  onRoute?: (route: RouteOptions) => void
  // registered after the real routes, before ready
  extra?: (app: FastifyInstance) => void
}

// The real auth plugin and routes on a mini app. Tests mock createAuth,
// findMembership, and the store stays in memory.
export const buildApi = async (
  options: BuildOptions = {}
): Promise<FastifyInstance> => {
  const app = Fastify()
  app.decorate('config', {
    PUBLIC_URL: 'https://rcon.example.com/',
    MCP_ENABLED: false,
  } as never)
  app.decorate('db', (options.db ?? {}) as never)
  app.setValidatorCompiler(validatorCompiler)
  app.setSerializerCompiler(serializerCompiler)
  app.setErrorHandler(errorHandler)
  await app.register(sensible)
  await app.register(requestContext, requestContextConfig())
  await app.register(
    fp(
      async (fastify) => {
        fastify.decorate('redis', {} as never)
      },
      { name: 'redis' }
    )
  )
  await app.register(rateLimit, rateLimitOptions())
  await app.register(swagger, {
    openapi: { info: { title: 'test', version: '0' } },
    transform: jsonSchemaTransform,
  })
  if (options.docs) {
    await app.register(swaggerUi, swaggerUiConfig())
  }
  if (options.onRoute) app.addHook('onRoute', options.onRoute)
  await app.register(fp(async () => {}, { name: 'database' }))
  await app.register(auth)
  await app.register(requestPipeline)
  await app.register(autoload, { dir: routesDir, options: { prefix: '/api' } })
  options.extra?.(app)
  if (options.defaultOrigin !== false) {
    defaultOrigin(app, 'https://rcon.example.com')
  }
  await app.ready()
  return app
}
