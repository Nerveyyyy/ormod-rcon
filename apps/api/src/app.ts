import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import autoload from '@fastify/autoload'
import {
  serializerCompiler,
  validatorCompiler,
} from '@fastify/type-provider-zod'
import Fastify, { type FastifyInstance } from 'fastify'
import { clientIpHook } from './lib/client-ip.js'
import { errorHandler } from './lib/error-handler.js'
import { loggerOptions, RequestLogController } from './lib/logger.js'
import { requestIdGenerator } from './lib/request-id.js'
import { parseTrustedProxies } from './lib/trusted-proxies.js'
import env, { autoConfig as envConfig } from './plugins/env.js'

const rootDir = dirname(fileURLToPath(import.meta.url))

export const buildApp = async (): Promise<FastifyInstance> => {
  const trustedProxies = parseTrustedProxies(process.env.TRUSTED_PROXIES)
  const app = Fastify({
    logger: loggerOptions(),
    logController: new RequestLogController(),
    trustProxy: trustedProxies,
    connectionTimeout: 120_000,
    // node needs headersTimeout <= requestTimeout, and a headersTimeout above
    // keepAliveTimeout keeps idle keep-alive sockets from being cut early
    requestTimeout: 70_000,
    keepAliveTimeout: 65_000,
    http: {
      headersTimeout: 66_000,
    },
    // a replica can wait on the migration lock while another one migrates
    pluginTimeout: 120_000,
    genReqId: requestIdGenerator(trustedProxies),
  })

  // before any plugin, so the rate limiter already sees the client ip
  app.addHook(
    'onRequest',
    clientIpHook(trustedProxies, process.env.CLIENT_IP_HEADER)
  )
  app.addHook('onRequest', async (request, reply) => {
    reply.header('x-request-id', request.id)
  })

  await app.register(env, envConfig())

  app.setValidatorCompiler(validatorCompiler)
  app.setSerializerCompiler(serializerCompiler)
  // routes copy the error handler when they register, so set it first
  app.setErrorHandler(errorHandler)

  await app.register(autoload, {
    dir: join(rootDir, 'plugins/external'),
    options: {},
  })
  await app.register(autoload, {
    dir: join(rootDir, 'plugins/app'),
    options: {},
  })
  await app.register(autoload, {
    dir: join(rootDir, 'routes'),
    options: { prefix: '/api' },
  })

  app.setNotFoundHandler(
    {
      preHandler: app.rateLimit({
        max: 20,
        timeWindow: 1000,
      }),
    },
    (request, reply) => {
      if (
        app.serveWeb &&
        request.method === 'GET' &&
        !request.url.startsWith('/api') &&
        !request.url.startsWith('/.well-known/')
      ) {
        return reply.sendFile('index.html')
      }

      return reply.notFound()
    }
  )

  return app
}
