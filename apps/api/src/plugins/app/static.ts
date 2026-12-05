import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import fastifyStatic from '@fastify/static'
import fp from 'fastify-plugin'

declare module 'fastify' {
  interface FastifyInstance {
    serveWeb: boolean
  }
}

const webDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../../web')

export default fp(
  async (fastify) => {
    const present = existsSync(webDir)
    fastify.decorate('serveWeb', present)
    if (!present) return

    // sendFile for the not-found fallback, without the file routes
    await fastify.register(fastifyStatic, { root: webDir, serve: false })

    await fastify.register(async (files) => {
      files.addHook('onRoute', (route) => {
        route.config = { ...route.config, public: true }
      })
      await files.register(fastifyStatic, {
        root: webDir,
        wildcard: false,
        decorateReply: false,
      })
    })
  },
  { name: 'static' }
)
