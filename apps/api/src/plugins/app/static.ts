import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import fastifyStatic from '@fastify/static'
import type { FastifyPluginAsync } from 'fastify'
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

export const webFiles: FastifyPluginAsync<{ root: string }> = async (
  files,
  { root }
) => {
  files.addHook('onRoute', (route) => {
    // a page loads dozens of pictures at once, so files skip the global limit
    route.config = { ...route.config, public: true, rateLimit: false }
  })
  // index.html goes out of the not-found fallback, with the site key
  await files.register(fastifyStatic, {
    root,
    wildcard: false,
    index: false,
    decorateReply: false,
    setHeaders: (reply, path) => {
      if (path.startsWith(join(root, 'items') + sep)) {
        reply.header('cache-control', 'public, max-age=86400')
      }
    },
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

    await fastify.register(webFiles, { root: webDir })
  },
  { name: 'static', dependencies: ['@fastify/env'] }
)
