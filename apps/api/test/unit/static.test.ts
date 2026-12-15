import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import rateLimit from '@fastify/rate-limit'
import Fastify from 'fastify'
import fp from 'fastify-plugin'
import { describe, expect, it } from 'vitest'
import staticPlugin, { webFiles, withSiteKey } from '#plugins/app/static.js'
import { skipsLimit } from '#plugins/external/rate-limit.js'

describe('staticPlugin', () => {
  it('marks serveWeb false when no built web dir is present', async () => {
    const app = Fastify()
    await app.register(
      fp(
        async (fastify) => {
          fastify.decorate('config', {} as never)
        },
        { name: '@fastify/env' }
      )
    )
    await app.register(staticPlugin)
    await app.ready()
    expect(app.serveWeb).toBe(false)
    await app.close()
  })

  describe('webFiles', () => {
    const build = async () => {
      const root = mkdtempSync(join(tmpdir(), 'web-'))
      mkdirSync(join(root, 'items'))
      writeFileSync(join(root, 'index.html'), '<html></html>')
      writeFileSync(join(root, 'items', 'axe.webp'), 'x')
      const app = Fastify()
      await app.register(rateLimit, {
        max: 2,
        timeWindow: '1 minute',
        allowList: skipsLimit,
      })
      await app.register(webFiles, { root })
      app.get('/api/ping', () => {
        return 'pong'
      })
      await app.ready()
      return app
    }

    it('serves files past the rate limit', async () => {
      const app = await build()
      for (let i = 0; i < 5; i++) {
        const res = await app.inject({ url: '/items/axe.webp' })
        expect(res.statusCode).toBe(200)
      }
      await app.close()
    })

    it('still limits other routes', async () => {
      const app = await build()
      const codes = []
      for (let i = 0; i < 3; i++) {
        codes.push((await app.inject({ url: '/api/ping' })).statusCode)
      }
      expect(codes).toEqual([200, 200, 429])
      await app.close()
    })

    it('caches pictures for a day and leaves other files alone', async () => {
      const app = await build()
      const picture = await app.inject({ url: '/items/axe.webp' })
      expect(picture.headers['cache-control']).toBe('public, max-age=86400')
      const page = await app.inject({ url: '/index.html' })
      expect(page.headers['cache-control']).not.toBe('public, max-age=86400')
      await app.close()
    })
  })

  it('injects the escaped site key into the head', () => {
    const html = '<html><head><title>x</title></head><body></body></html>'
    expect(withSiteKey(html, 'a"b<c')).toBe(
      '<html><head><title>x</title>' +
        '<meta name="turnstile-site-key" content="a&quot;b&lt;c" />' +
        '</head><body></body></html>'
    )
  })
})
