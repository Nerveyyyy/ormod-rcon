import Fastify from 'fastify'
import { describe, expect, it } from 'vitest'
import staticPlugin, { withSiteKey } from '../../src/plugins/app/static.js'

describe('static plugin', () => {
  it('marks serveWeb false when no built web dir is present', async () => {
    const app = Fastify()
    await app.register(staticPlugin)
    await app.ready()
    expect(app.serveWeb).toBe(false)
    await app.close()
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
