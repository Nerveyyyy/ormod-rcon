import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import fastifyStatic from '@fastify/static'
import fp from 'fastify-plugin'

declare module 'fastify' {
  interface FastifyInstance {
    serveWeb: boolean
    indexHtml: string
  }
}

const webDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../../web')

const escapeAttribute = (value: string): string => {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

export const withSiteKey = (html: string, siteKey: string): string => {
  const meta = `<meta name="turnstile-site-key" content="${escapeAttribute(siteKey)}" />`
  return html.replace('</head>', () => {
    return `${meta}</head>`
  })
}

export default fp(
  async (fastify) => {
    const present = existsSync(webDir)
    fastify.decorate('serveWeb', present)
    fastify.decorate('indexHtml', '')
    if (!present) return

    const { TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY } = fastify.config
    const html = readFileSync(join(webDir, 'index.html'), 'utf8')
    fastify.indexHtml =
      TURNSTILE_SITE_KEY && TURNSTILE_SECRET_KEY
        ? withSiteKey(html, TURNSTILE_SITE_KEY)
        : html

    await fastify.register(async (files) => {
      files.addHook('onRoute', (route) => {
        route.config = { ...route.config, public: true }
      })
      // index.html goes out of the not-found fallback, with the site key
      await files.register(fastifyStatic, {
        root: webDir,
        wildcard: false,
        index: false,
        decorateReply: false,
      })
    })
  },
  { name: 'static', dependencies: ['@fastify/env'] }
)
