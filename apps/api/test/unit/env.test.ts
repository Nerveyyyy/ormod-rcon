import Fastify from 'fastify'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import env, { autoConfig } from '../../src/plugins/env.js'

const REQUIRED = {
  PUBLIC_URL: 'http://localhost:3000',
  DATABASE_URL: 'postgres://localhost:5432/x',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  ORMOD_SECRET_KEY: 'x',
  REDIS_URL: 'redis://localhost:6379',
}

const OPTIONAL = [
  'HOST',
  'PORT',
  'LOG_LEVEL',
  'TRUSTED_PROXIES',
  'CLIENT_IP_HEADER',
  'MCP_ENABLED',
  'STEAM_API_KEY',
  'TURNSTILE_SITE_KEY',
  'TURNSTILE_SECRET_KEY',
  'IP_LOOKUP_ENABLED',
  'IP_LOOKUP_API_KEY',
  'METRICS_RAW_RETENTION_HOURS',
  'METRICS_FINE_RETENTION_HOURS',
]

let saved: NodeJS.ProcessEnv

const build = async () => {
  const app = Fastify()
  await app.register(env, autoConfig())
  await app.ready()
  return app
}

describe('env config', () => {
  beforeEach(() => {
    saved = { ...process.env }
    for (const key of OPTIONAL) delete process.env[key]
    Object.assign(process.env, REQUIRED)
  })

  afterEach(() => {
    process.env = saved
  })

  it('applies defaults and leaves optional values unset', async () => {
    const app = await build()
    expect(app.config).toMatchObject({
      HOST: '127.0.0.1',
      PORT: 3000,
      LOG_LEVEL: 'info',
      MCP_ENABLED: false,
      IP_LOOKUP_ENABLED: false,
      METRICS_RAW_RETENTION_HOURS: 6,
      METRICS_FINE_RETENTION_HOURS: 24,
    })
    expect(app.config.TRUSTED_PROXIES).toBeUndefined()
    expect(app.config.CLIENT_IP_HEADER).toBeUndefined()
    expect(app.config.STEAM_API_KEY).toBeUndefined()
    expect(app.config.TURNSTILE_SITE_KEY).toBeUndefined()
    expect(app.config.TURNSTILE_SECRET_KEY).toBeUndefined()
    expect(app.config.IP_LOOKUP_API_KEY).toBeUndefined()
    await app.close()
  })

  it('coerces numbers and booleans from strings', async () => {
    process.env.PORT = '8080'
    process.env.MCP_ENABLED = 'true'
    process.env.IP_LOOKUP_ENABLED = 'true'
    const app = await build()
    expect(app.config.PORT).toBe(8080)
    expect(app.config.MCP_ENABLED).toBe(true)
    expect(app.config.IP_LOOKUP_ENABLED).toBe(true)
    await app.close()
  })

  it('keeps set optional values', async () => {
    process.env.TRUSTED_PROXIES = '10.0.0.0/8, 1.2.3.4'
    process.env.CLIENT_IP_HEADER = 'cf-connecting-ip'
    process.env.STEAM_API_KEY = 'steam-key'
    process.env.TURNSTILE_SITE_KEY = 'site-key'
    process.env.TURNSTILE_SECRET_KEY = 'secret-key'
    process.env.IP_LOOKUP_API_KEY = 'ip-key'
    const app = await build()
    expect(app.config.TRUSTED_PROXIES).toBe('10.0.0.0/8, 1.2.3.4')
    expect(app.config.CLIENT_IP_HEADER).toBe('cf-connecting-ip')
    expect(app.config.STEAM_API_KEY).toBe('steam-key')
    expect(app.config.TURNSTILE_SITE_KEY).toBe('site-key')
    expect(app.config.TURNSTILE_SECRET_KEY).toBe('secret-key')
    expect(app.config.IP_LOOKUP_API_KEY).toBe('ip-key')
    await app.close()
  })

  it.each([
    ['PUBLIC_URL', undefined],
    ['PUBLIC_URL', 'localhost:3000'],
    ['PORT', 'abc'],
    ['BETTER_AUTH_SECRET', 'short'],
    ['DATABASE_URL', ''],
    ['METRICS_RAW_RETENTION_HOURS', '0'],
    ['METRICS_FINE_RETENTION_HOURS', '1.5'],
  ])('rejects %s=%s', async (key, value) => {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
    await expect(build()).rejects.toThrow(key)
  })

  it('drops the removed knobs from config', async () => {
    process.env.CORS_ORIGIN = 'http://nope'
    process.env.RATE_LIMIT_MAX = '5'
    process.env.CAPTCHA_PROVIDER = 'hcaptcha'
    const app = await build()
    expect(app.config).not.toHaveProperty('CORS_ORIGIN')
    expect(app.config).not.toHaveProperty('SERVE_WEB_DIR')
    expect(app.config).not.toHaveProperty('RATE_LIMIT_MAX')
    expect(app.config).not.toHaveProperty('CAPTCHA_PROVIDER')
    await app.close()
  })
})
