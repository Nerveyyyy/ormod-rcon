import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import autoload from '@fastify/autoload'
import {
  serializerCompiler,
  validatorCompiler,
} from '@fastify/type-provider-zod'
import type { FastifyPluginAsync } from 'fastify'
import { loggerOptions, RequestLogController } from './lib/logger.js'
import {
  clientIpHook,
  errorHandler,
  parseTrustedProxies,
  requestIdGenerator,
} from './lib/server.js'
import type { LookupsPluginOptions } from './plugins/app/lookups.js'
import type { QueuesPluginOptions } from './plugins/app/queues.js'
import type { RconPluginOptions } from './plugins/app/rcon.js'
import type { WebhooksPluginOptions } from './plugins/app/webhooks.js'

const rootDir = dirname(fileURLToPath(import.meta.url))

export const serverOptions = () => {
  const trustedProxies = parseTrustedProxies(process.env.TRUSTED_PROXIES)
  return {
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
  }
}

// the options reach every plugin under plugins/app, which pick what they use
export type ServiceAppOptions = RconPluginOptions &
  QueuesPluginOptions &
  LookupsPluginOptions &
  WebhooksPluginOptions

const serviceApp: FastifyPluginAsync<ServiceAppOptions> = async (
  fastify,
  opts
) => {
  fastify.setValidatorCompiler(validatorCompiler)
  fastify.setSerializerCompiler(serializerCompiler)
  // routes copy the error handler when they register, so set it first
  fastify.setErrorHandler(errorHandler)

  // core holds env, so it loads before anything reads fastify.config
  await fastify.register(autoload, {
    dir: join(rootDir, 'plugins/core'),
    options: {},
  })

  // before the external plugins, so the rate limiter sees the client ip
  fastify.addHook(
    'onRequest',
    clientIpHook(
      parseTrustedProxies(fastify.config.TRUSTED_PROXIES),
      fastify.config.CLIENT_IP_HEADER
    )
  )
  fastify.addHook('onRequest', async (request, reply) => {
    reply.header('x-request-id', request.id)
  })

  await fastify.register(autoload, {
    dir: join(rootDir, 'plugins/external'),
    options: {},
  })
  await fastify.register(autoload, {
    dir: join(rootDir, 'plugins/app'),
    options: opts,
  })
  await fastify.register(autoload, {
    dir: join(rootDir, 'routes'),
    options: { prefix: '/api' },
    routeParams: true,
  })

  fastify.setNotFoundHandler(
    {
      preHandler: fastify.rateLimit({
        max: 20,
        timeWindow: 1000,
      }),
    },
    (request, reply) => {
      if (
        fastify.serveWeb &&
        request.method === 'GET' &&
        !request.url.startsWith('/api') &&
        !request.url.startsWith('/items/') &&
        !request.url.startsWith('/.well-known/')
      ) {
        return reply.type('text/html; charset=utf-8').send(fastify.indexHtml)
      }

      return reply.notFound()
    }
  )
}

export default serviceApp
