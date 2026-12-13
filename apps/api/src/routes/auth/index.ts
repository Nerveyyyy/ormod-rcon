import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { proxyAuth } from './service.js'

const auth: FastifyPluginAsyncZod = async (fastify) => {
  // better-auth parses the body itself, form-encoded token requests included
  fastify.removeAllContentTypeParsers()
  fastify.addContentTypeParser(
    '*',
    { parseAs: 'buffer' },
    (_request, body, done) => {
      done(null, body)
    }
  )

  fastify.route({
    method: ['GET', 'POST'],
    url: '/*',
    schema: { hide: true },
    config: { public: true },
    handler: proxyAuth,
  })
}

export default auth
