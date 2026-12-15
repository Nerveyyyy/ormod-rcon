import { randomUUIDv7 } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import {
  and,
  auditLog,
  ban,
  banServer,
  eq,
  organization,
  player,
  playerSession,
  server,
  steamProfile,
  webhookRule,
} from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { RconError } from 'ormod-rcon'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { DAY_MS } from '#lib/schemas.js'
import { asUser, call, settle, startApp } from '../helpers/integration.js'
import type { StubRcon } from '../helpers/stub-rcon.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const STEAM = '76561198000000001'
const OTHER = '76561198000000002'
const LOCATION = { x: 1, y: 2, z: 3 }
const BASE_INFO = {
  serverName: 'Brazen',
  version: '1.0.0',
  maxPlayers: 32,
  players: 5,
  uptimeMs: 100_000,
  fps: 60,
}

interface Post {
  url: string
  body: {
    embeds: {
      title: string
      description?: string
      fields: { name: string; value: string }[]
      footer: { text: string }
    }[]
    allowed_mentions: { parse: string[] }
  }
}

describe('/api/webhooks', () => {
  let app: FastifyInstance
  let owner = ''
  let member = ''
  let organizationId = ''
  let counter = 0
  const stubs = stubFactory()
  const realFetch = globalThis.fetch
  const posts: Post[] = []
  let failNext = 0
  let failUrl = ''
  let status = 204

  const makeServer = async (
    fps = { value: 60 },
    uptime = { value: 100_000 }
  ) => {
    counter += 1
    const id = randomUUIDv7()
    const [row] = await app.db
      .insert(server)
      .values({
        id,
        organizationId,
        name: `Hooked ${counter}`,
        host: `hook${counter}.example.com`,
        port: 27_015,
        password: app.encrypter.encrypt('secret', id),
        enabled: false,
      })
      .returning()
    await app.rcon.create({ ...row!, enabled: true })
    const stub = stubs.latest(`hook${counter}.example.com`) as StubRcon
    stub.handlers.set('serverinfo', () => {
      return {
        ...BASE_INFO,
        fps: fps.value,
        uptimeMs: uptime.value,
      }
    })
    stub.handlers.set('getplayers', () => {
      return { players: [] }
    })
    return { id, stub, name: `Hooked ${counter}` }
  }

  const makeRule = async (
    kind: string,
    options: Record<string, unknown>,
    extra: Record<string, unknown> = {}
  ) => {
    counter += 1
    const res = await call(app, owner, 'POST', '/api/webhooks', {
      name: `Rule ${counter}`,
      url: `https://discord.com/api/webhooks/123/token-${counter}`,
      kind,
      options,
      ...extra,
    })
    expect(res.statusCode, res.body).toBe(201)
    return res.json().id as string
  }

  beforeAll(async () => {
    app = (
      await startApp(
        {},
        {
          createRcon: stubs.createRcon,
          infoIntervalMs: 40,
          flaggedJoinDelayMs: 100,
        }
      )
    ).app
    owner = await asUser(app, 'owner')
    member = await asUser(app, 'member')
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
    vi.stubGlobal(
      'fetch',
      async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input)
        if (!url.startsWith('https://discord.com/')) {
          return realFetch(input, init)
        }
        posts.push({ url, body: JSON.parse(init?.body as string) })
        if (failNext > 0 && url === failUrl) {
          failNext -= 1
          return new Response('{"retry_after":0.1}', { status: 429 })
        }
        return new Response(null, { status })
      }
    )
  })

  afterEach(() => {
    posts.length = 0
    status = 204
  })

  afterAll(async () => {
    vi.unstubAllGlobals()
    await app?.close()
  })

  // rule ids come back from the api, the url token tells the rule apart
  const tokenOf = async (ruleId: string) => {
    const [row] = await app.db
      .select()
      .from(webhookRule)
      .where(eq(webhookRule.id, ruleId))
    return app.encrypter.decrypt(row!.url, ruleId)
  }
  const postsOfRule = async (ruleId: string) => {
    const url = await tokenOf(ruleId)
    return posts.filter((post) => {
      return post.url === url
    })
  }
  const expectPosts = async (ruleId: string, count: number) => {
    await vi.waitFor(
      async () => {
        expect(await postsOfRule(ruleId)).toHaveLength(count)
      },
      { timeout: 8_000 }
    )
  }
  const expectQuiet = async (ruleId: string, count = 0, wait = 400) => {
    await sleep(wait)
    expect(await postsOfRule(ruleId)).toHaveLength(count)
  }

  describe('rules', () => {
    const body = (overrides: Record<string, unknown> = {}) => {
      return {
        name: 'Rule',
        url: 'https://discord.com/api/webhooks/1/abc',
        kind: 'restart',
        options: {},
        ...overrides,
      }
    }

    it.each([
      ['http', 'http://discord.com/api/webhooks/1/abc'],
      ['another host', 'https://example.com/api/webhooks/1/abc'],
      ['a lookalike host', 'https://discord.com.evil.test/api/webhooks/1/abc'],
      ['a subdomain', 'https://evil.discord.com/api/webhooks/1/abc'],
      ['credentials', 'https://user:pw@discord.com/api/webhooks/1/abc'],
      ['a port', 'https://discord.com:8443/api/webhooks/1/abc'],
      ['another path', 'https://discord.com/channels/1/2'],
    ])('refuses %s', async (_name, url) => {
      const res = await call(app, owner, 'POST', '/api/webhooks', body({ url }))
      expect(res.statusCode).toBe(400)
    })

    it.each([
      'https://discordapp.com/api/webhooks/1/abc',
      'https://ptb.discord.com/api/webhooks/1/abc',
      'https://canary.discord.com/api/webhooks/1/abc',
    ])('accepts %s', async (url) => {
      const res = await call(app, owner, 'POST', '/api/webhooks', body({ url }))
      expect(res.statusCode).toBe(201)
    })

    it.each([
      ['a non-list keywords', { kind: 'chat', options: { keywords: 'x' } }],
      ['an empty keyword', { kind: 'chat', options: { keywords: [''] } }],
      [
        'a command with a space',
        { kind: 'command', options: { commands: ['spawn wood'] } },
      ],
      [
        'a bare slash command',
        { kind: 'command', options: { commands: ['/'] } },
      ],
      [
        'a command over 50 characters',
        { kind: 'command', options: { commands: ['a'.repeat(51)] } },
      ],
      ['a blank keyword', { kind: 'chat', options: { keywords: ['  '] } }],
      [
        'a keyword over 50 characters',
        { kind: 'chat', options: { keywords: ['a'.repeat(51)] } },
      ],
      [
        'more than 20 keywords',
        {
          kind: 'chat',
          options: {
            keywords: Array.from({ length: 21 }, (_, index) => {
              return `k${index}`
            }),
          },
        },
      ],
      ['no options', { kind: 'death', options: undefined }],
      ['no flags', { kind: 'flagged_join', options: { flags: [] } }],
      ['an unknown flag', { kind: 'flagged_join', options: { flags: ['x'] } }],
      ['an unknown kind', { kind: 'join', options: {} }],
      [
        'a burst with no window',
        { kind: 'anticheat_burst', options: { count: 3 } },
      ],
      ['a NUL in the name', { name: 'a\0b' }],
      ['a NUL in a keyword', { kind: 'chat', options: { keywords: ['a\0b'] } }],
      [
        'a NUL in a violation',
        { kind: 'anticheat', options: { violations: ['a\0b'] } },
      ],
    ])('refuses %s', async (_name, override) => {
      const res = await call(
        app,
        owner,
        'POST',
        '/api/webhooks',
        body(override)
      )
      expect(res.statusCode).toBe(400)
    })

    it('keeps the url out of every response and out of the audit row', async () => {
      const url = 'https://discord.com/api/webhooks/777/secret-token'
      const created = await call(
        app,
        owner,
        'POST',
        '/api/webhooks',
        body({ url })
      )
      expect(created.statusCode).toBe(201)
      const { id } = created.json()
      expect(created.body).not.toContain('secret-token')
      expect(created.json()).toMatchObject({ kind: 'restart', options: {} })

      const [row] = await app.db
        .select()
        .from(webhookRule)
        .where(eq(webhookRule.id, id))
      expect(row?.url).not.toContain('secret-token')
      expect(app.encrypter.decrypt(row!.url, id)).toBe(url)

      for (const res of [
        await call(app, owner, 'GET', '/api/webhooks'),
        await call(app, owner, 'GET', `/api/webhooks/${id}`),
        await call(app, owner, 'PATCH', `/api/webhooks/${id}`, {
          name: 'Renamed',
          url,
        }),
      ]) {
        expect(res.statusCode).toBe(200)
        expect(res.body).not.toContain('secret-token')
      }
      await vi.waitFor(async () => {
        const rows = await app.db
          .select()
          .from(auditLog)
          .where(eq(auditLog.target, id))
        expect(
          rows
            .map((r) => {
              return r.action
            })
            .sort()
        ).toEqual(['webhook.create', 'webhook.update'])
        expect(JSON.stringify(rows)).not.toContain('secret-token')
        expect(rows[0]?.details).toMatchObject({ url: '[redacted]' })
        expect(
          rows
            .map((r) => {
              return r.targetLabel
            })
            .sort()
        ).toEqual(['Renamed', 'Rule'])
      })
    })

    it('replaces kind and options together and refuses one without the other', async () => {
      const id = await makeRule('chat', { keywords: ['hello'] })
      const only = await call(app, owner, 'PATCH', `/api/webhooks/${id}`, {
        options: { keywords: ['x'] },
      })
      expect(only.statusCode).toBe(400)
      const both = await call(app, owner, 'PATCH', `/api/webhooks/${id}`, {
        kind: 'death',
        options: { headshotOnly: true },
        enabled: false,
      })
      expect(both.json()).toMatchObject({
        kind: 'death',
        options: { headshotOnly: true },
        enabled: false,
      })
    })

    it('deletes a rule and answers 404 afterwards', async () => {
      const id = await makeRule('restart', {})
      const removed = await call(app, owner, 'DELETE', `/api/webhooks/${id}`)
      expect(removed.statusCode).toBe(200)
      expect(removed.json().id).toBe(id)
      expect(removed.json().url).toBeUndefined()
      await vi.waitFor(async () => {
        const [row] = await app.db
          .select()
          .from(auditLog)
          .where(
            and(eq(auditLog.action, 'webhook.delete'), eq(auditLog.target, id))
          )
        expect(row?.targetLabel).toBe(removed.json().name)
      })
      const res = await call(app, owner, 'GET', `/api/webhooks/${id}`)
      expect(res.statusCode).toBe(404)
      expect(res.json().code).toBe('WEBHOOK_NOT_FOUND')
    })

    it('refuses a server of another community', async () => {
      const res = await call(
        app,
        owner,
        'POST',
        '/api/webhooks',
        body({ serverIds: [randomUUIDv7()] })
      )
      expect(res.statusCode).toBe(404)
      expect(res.json().code).toBe('SERVER_NOT_FOUND')
    })

    it('answers 403 to a member on every route', async () => {
      const id = await makeRule('restart', {})
      for (const [method, url] of [
        ['GET', '/api/webhooks'],
        ['POST', '/api/webhooks'],
        ['GET', `/api/webhooks/${id}`],
        ['PATCH', `/api/webhooks/${id}`],
        ['DELETE', `/api/webhooks/${id}`],
        ['POST', `/api/webhooks/${id}/test`],
      ] as const) {
        const res = await call(
          app,
          member,
          method,
          url,
          method === 'POST' ? body() : {}
        )
        expect(res.statusCode, `${method} ${url}`).toBe(403)
      }
    })

    it('sends a test message, and reports a failure', async () => {
      const id = await makeRule('restart', {})
      const ok = await call(app, owner, 'POST', `/api/webhooks/${id}/test`)
      expect(ok.statusCode).toBe(204)
      expect(await postsOfRule(id)).toHaveLength(1)

      status = 500
      const bad = await call(app, owner, 'POST', `/api/webhooks/${id}/test`)
      expect(bad.statusCode).toBe(502)
      expect(bad.body).not.toContain('token')
      expect(bad.json().code).toBe('WEBHOOK_TEST_FAILED')
      await vi.waitFor(async () => {
        const rows = await app.db
          .select()
          .from(auditLog)
          .where(eq(auditLog.target, id))
        expect(
          rows.filter((row) => {
            return row.action === 'webhook.send_test'
          })
        ).toHaveLength(1)
      })
    })

    it('pages the list with a cursor', async () => {
      const first = await makeRule('restart', {})
      const second = await makeRule('restart', {})
      const seen: string[] = []
      let cursor: string | null = ''
      while (cursor !== null) {
        const query = cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''
        const res = await call(
          app,
          owner,
          'GET',
          `/api/webhooks?limit=1&sort=createdAt&order=desc${query}`
        )
        expect(res.statusCode).toBe(200)
        const page = res.json() as {
          items: { id: string }[]
          nextCursor: string | null
        }
        expect(page.items.length).toBeLessThanOrEqual(1)
        seen.push(
          ...page.items.map((item) => {
            return item.id
          })
        )
        cursor = page.nextCursor
      }
      expect(seen.slice(0, 2)).toEqual([second, first])
      expect(new Set(seen).size).toBe(seen.length)
    })
  })

  describe('matching', () => {
    it('fires a chat rule on a match and respects serverIds', async () => {
      const a = await makeServer()
      const b = await makeServer()
      const rule = await makeRule(
        'chat',
        { keywords: ['grief', 'cheat'] },
        { serverIds: [a.id] }
      )
      const chat = (message: string) => {
        return {
          name: 'player.chat' as const,
          steamId: STEAM,
          displayName: 'Alex',
          channel: 'global',
          message,
        }
      }

      a.stub.gameEvent(chat('nothing here'), randomUUIDv7())
      b.stub.gameEvent(chat('a GRIEF report'), randomUUIDv7())
      await expectQuiet(rule)
      a.stub.gameEvent(chat('a GRIEF report'), randomUUIDv7())
      await expectPosts(rule, 1)
      await expectQuiet(rule, 1)
    })

    it('matches any keyword without regard to case and treats symbols literally', async () => {
      const { stub } = await makeServer()
      const rule = await makeRule('chat', { keywords: [' Grief ', 'a.b('] })
      const say = (message: string) => {
        stub.gameEvent(
          {
            name: 'player.chat',
            steamId: STEAM,
            displayName: 'Alex',
            channel: 'global',
            message,
          },
          randomUUIDv7()
        )
      }

      say('nothing here')
      say('axb(')
      await expectQuiet(rule)
      say('so much GRIEFING')
      await expectPosts(rule, 1)
      say('is a.b( bad')
      await expectPosts(rule, 2)
    })

    it('forwards every chat message when the keyword list is empty', async () => {
      const { stub } = await makeServer()
      const rule = await makeRule('chat', { keywords: [] })
      stub.gameEvent(
        {
          name: 'player.chat',
          steamId: STEAM,
          displayName: 'Alex',
          channel: 'global',
          message: 'anything',
        },
        randomUUIDv7()
      )
      await expectPosts(rule, 1)
    })

    it('stores trimmed keywords and defaults them to none', async () => {
      const trimmed = await makeRule('chat', { keywords: ['  grief '] })
      const bare = await makeRule('chat', {})
      const get = async (id: string) => {
        return (await call(app, owner, 'GET', `/api/webhooks/${id}`)).json()
      }
      expect((await get(trimmed)).options).toEqual({ keywords: ['grief'] })
      expect((await get(bare)).options).toEqual({ keywords: [] })
    })

    it('sends one embed, with no mentions and escaped markdown', async () => {
      const { stub, name } = await makeServer()
      const rule = await makeRule('chat', {})
      stub.gameEvent(
        {
          name: 'player.chat',
          steamId: STEAM,
          displayName: '**Alex**',
          channel: 'global',
          message: '@everyone **hi** [x](https://x.test)',
        },
        randomUUIDv7()
      )
      await expectPosts(rule, 1)
      const [post] = await postsOfRule(rule)
      expect(post?.body.allowed_mentions).toEqual({ parse: [] })
      expect(post?.body.embeds).toHaveLength(1)
      const [embed] = post!.body.embeds
      expect(embed?.description).toBe(
        '@everyone \\*\\*hi\\*\\* \\[x\\]\\(https://x.test\\)'
      )
      expect(embed?.fields).toContainEqual({
        name: 'Player',
        value: '\\*\\*Alex\\*\\*',
        inline: true,
      })
      expect(embed?.footer.text).toBe(name)
    })

    it('filters deaths by distance and headshot', async () => {
      const { stub } = await makeServer()
      const far = await makeRule('death', { minDistance: 50 })
      const head = await makeRule('death', { headshotOnly: true })
      const death = (distance: number, headshot: boolean) => {
        return {
          name: 'player.death' as const,
          steamId: STEAM,
          location: LOCATION,
          cause: 'gunshot',
          killerSteamId: OTHER,
          killerName: 'Bo',
          killer: 'player',
          weapon: 'rifle',
          distance,
          headshot,
        }
      }
      stub.gameEvent(death(10, false), randomUUIDv7())
      await expectQuiet(far)
      expect(await postsOfRule(head)).toHaveLength(0)
      stub.gameEvent(death(80, false), randomUUIDv7())
      await expectPosts(far, 1)
      expect(await postsOfRule(head)).toHaveLength(0)
      stub.gameEvent(death(5, true), randomUUIDv7())
      await expectPosts(head, 1)
      expect(await postsOfRule(far)).toHaveLength(1)
    })

    it('filters anticheat alerts by violation', async () => {
      const { stub } = await makeServer()
      const rule = await makeRule('anticheat', { violations: ['speed'] })
      const alert = (violation: string) => {
        return {
          name: 'anticheat.alert' as const,
          steamId: STEAM,
          violation,
          location: LOCATION,
        }
      }
      stub.gameEvent(alert('fly'), randomUUIDv7())
      await expectQuiet(rule)
      stub.gameEvent(alert('speed'), randomUUIDv7())
      await expectPosts(rule, 1)
    })

    it('fires a burst once per player and window', async () => {
      const { stub } = await makeServer()
      const rule = await makeRule('anticheat_burst', {
        count: 3,
        windowMinutes: 10,
      })
      const alert = (steamId: string) => {
        stub.gameEvent(
          {
            name: 'anticheat.alert',
            steamId,
            violation: 'speed',
            location: LOCATION,
          },
          randomUUIDv7()
        )
      }
      alert(STEAM)
      alert(STEAM)
      await expectQuiet(rule)
      alert(STEAM)
      await expectPosts(rule, 1)
      alert(STEAM)
      alert(STEAM)
      await expectQuiet(rule, 1)
      // another player has a window of their own
      alert(OTHER)
      alert(OTHER)
      alert(OTHER)
      await expectPosts(rule, 2)
    })

    it('fires on restart', async () => {
      const uptime = { value: 100_000 }
      const { id, stub } = await makeServer({ value: 60 }, uptime)
      const rule = await makeRule('restart', {})
      stub.becomeReady()
      await vi.waitFor(() => {
        expect(app.rcon.status(id).state).toBe('online')
      })
      await expectQuiet(rule)
      uptime.value = 500
      await expectPosts(rule, 1)
    })

    it('fires when a server drops and when it comes back, not on first connect', async () => {
      const { id, stub } = await makeServer()
      const online = await makeRule('server_online', {})
      const offline = await makeRule('server_offline', {})
      stub.becomeReady()
      await vi.waitFor(() => {
        expect(app.rcon.status(id).state).toBe('online')
      })
      await expectQuiet(online)
      stub.drop('DISCONNECTED', true)
      await expectPosts(offline, 1)
      stub.becomeReady()
      await expectPosts(online, 1)
      expect(await postsOfRule(offline)).toHaveLength(1)
    })

    it('fires a performance rule on the drop and on recovery only', async () => {
      const fps = { value: 60 }
      const { id, stub } = await makeServer(fps)
      const rule = await makeRule('performance', { minFps: 30, forSeconds: 1 })
      stub.becomeReady()
      await vi.waitFor(() => {
        expect(app.rcon.status(id).state).toBe('online')
      })
      await expectQuiet(rule)

      fps.value = 10
      await expectPosts(rule, 1)
      await expectQuiet(rule, 1, 600)

      fps.value = 60
      await expectPosts(rule, 2)
      await sleep(400)
      const titles = (await postsOfRule(rule)).map((p) => {
        return p.body.embeds[0]?.title
      })
      expect(titles).toEqual([
        'Server performance dropped',
        'Server performance recovered',
      ])
    })

    describe('command', () => {
      const run = (command: string, steamId = STEAM) => {
        return {
          name: 'server.command.executed' as const,
          steamId,
          command,
        }
      }

      it('posts every command when the list is empty', async () => {
        const { stub } = await makeServer()
        const rule = await makeRule('command', { commands: [] })
        stub.gameEvent(run('spawn wood 5'), randomUUIDv7())
        await expectPosts(rule, 1)
        stub.gameEvent(run('heal'), randomUUIDv7())
        await expectPosts(rule, 2)
      })

      it('matches the first word, ignoring case and arguments', async () => {
        const { stub } = await makeServer()
        const rule = await makeRule('command', {
          commands: [' /Spawn ', 'godmode'],
        })
        const get = await call(app, owner, 'GET', `/api/webhooks/${rule}`)
        expect(get.json().options).toEqual({ commands: ['spawn', 'godmode'] })
        stub.gameEvent(run('heal'), randomUUIDv7())
        stub.gameEvent(run('give spawn 1'), randomUUIDv7())
        await expectQuiet(rule)
        stub.gameEvent(run('SPAWN wood 5'), randomUUIDv7())
        await expectPosts(rule, 1)
        stub.gameEvent(run('godmode'), randomUUIDv7())
        await expectPosts(rule, 2)
      })

      it('names the player, and falls back to the steam id', async () => {
        const { stub } = await makeServer()
        const rule = await makeRule('command', {})
        await app.db.insert(player).values({
          organizationId,
          steamId: STEAM,
          name: 'Alex',
          firstSeenAt: new Date(),
          lastSeenAt: new Date(),
        })
        stub.gameEvent(run('spawn @everyone'), randomUUIDv7())
        await expectPosts(rule, 1)
        stub.gameEvent(run('noclip', OTHER), randomUUIDv7())
        await expectPosts(rule, 2)
        const [known, unknown] = await postsOfRule(rule)
        expect(known?.body.embeds[0]?.title).toBe('In-game command')
        expect(known?.body.embeds[0]?.description).toBe('spawn @everyone')
        expect(known?.body.allowed_mentions).toEqual({ parse: [] })
        expect(known?.body.embeds[0]?.fields).toContainEqual({
          name: 'Player',
          value: 'Alex',
          inline: true,
        })
        expect(unknown?.body.embeds[0]?.fields).toContainEqual({
          name: 'Player',
          value: OTHER,
          inline: true,
        })
      })

      it('respects serverIds', async () => {
        const a = await makeServer()
        const b = await makeServer()
        const rule = await makeRule('command', {}, { serverIds: [a.id] })
        b.stub.gameEvent(run('spawn'), randomUUIDv7())
        await expectQuiet(rule)
        a.stub.gameEvent(run('spawn'), randomUUIDv7())
        await expectPosts(rule, 1)
      })

      it('leaves moderation rules alone for a kick command', async () => {
        const { stub } = await makeServer()
        const rule = await makeRule('moderation', { bans: true, kicks: true })
        stub.gameEvent(run(`kick ${OTHER}`), randomUUIDv7())
        await expectQuiet(rule)
      })
    })

    describe('moderation', () => {
      const game = (name: 'player.kick' | 'player.ban') => {
        return {
          name,
          steamId: STEAM,
          reason: 'rule 1',
        }
      }

      it('fires on a game kick and a game ban, as configured', async () => {
        const { stub } = await makeServer()
        const both = await makeRule('moderation', { bans: true, kicks: true })
        const kicksOnly = await makeRule('moderation', {
          bans: false,
          kicks: true,
        })
        stub.gameEvent(game('player.kick'), randomUUIDv7())
        await expectPosts(both, 1)
        await expectPosts(kicksOnly, 1)
        stub.gameEvent(game('player.ban'), randomUUIDv7())
        await expectPosts(both, 2)
        await expectQuiet(kicksOnly, 1)
      })

      it('skips the echo of a panel ban that covers the server', async () => {
        const covered = await makeServer()
        const elsewhere = await makeServer()
        const rule = await makeRule('moderation', { bans: true, kicks: false })
        const [panelBan] = await app.db
          .insert(ban)
          .values({
            organizationId,
            type: 'player',
            steamId: STEAM,
            reason: 'cheating',
            scope: 'servers',
            source: 'panel',
          })
          .returning()
        await app.db.insert(banServer).values({
          banId: panelBan!.id,
          serverId: covered.id,
          steamId: STEAM,
          reason: 'cheating',
          source: 'panel',
        })

        covered.stub.gameEvent(game('player.ban'), randomUUIDv7())
        await expectQuiet(rule)
        // the panel ban does not cover this server, so this ban is the game's
        elsewhere.stub.gameEvent(game('player.ban'), randomUUIDv7())
        await expectPosts(rule, 1)
      })
    })

    describe('panel moderation', () => {
      const game = (name: 'player.kick' | 'player.ban') => {
        return { name, steamId: STEAM, reason: 'rule 1' }
      }

      const online = async () => {
        const made = await makeServer()
        made.stub.becomeReady()
        await vi.waitFor(() => {
          expect(app.rcon.status(made.id).state).toBe('online')
        })
        await settle(app, made.stub)
        return made
      }

      const fieldOf = (post: Post | undefined, name: string) => {
        return post?.body.embeds[0]?.fields.find((field) => {
          return field.name === name
        })?.value
      }

      it('posts a panel kick once and nothing for its echo', async () => {
        const { id, stub, name } = await online()
        const rule = await makeRule('moderation', { bans: true, kicks: true })
        const res = await call(
          app,
          owner,
          'POST',
          `/api/servers/${id}/players/${STEAM}/kick`,
          { reason: 'afk' }
        )
        expect(res.statusCode).toBe(204)
        await expectPosts(rule, 1)
        const [post] = await postsOfRule(rule)
        expect(post?.body.embeds[0]?.title).toBe('Player kicked')
        expect(fieldOf(post, 'Reason')).toBe('afk')
        expect(fieldOf(post, 'Servers')).toBe(name)

        stub.gameEvent(game('player.kick'), randomUUIDv7())
        await expectQuiet(rule, 1)
        // the echo used the marker up, so the next kick is the game's
        stub.gameEvent(game('player.kick'), randomUUIDv7())
        await expectPosts(rule, 2)
      })

      it('posts nothing for an echo that lands before the kick answers', async () => {
        const { id, stub } = await online()
        const rule = await makeRule('moderation', { bans: true, kicks: true })
        stub.handlers.set('kick', () => {
          stub.gameEvent(game('player.kick'), randomUUIDv7())
        })
        const res = await call(
          app,
          owner,
          'POST',
          `/api/servers/${id}/players/${STEAM}/kick`,
          { reason: 'afk' }
        )
        expect(res.statusCode).toBe(204)
        await expectPosts(rule, 1)
        await expectQuiet(rule, 1)
      })

      it('leaves no marker when the kick fails', async () => {
        const { id, stub } = await online()
        const rule = await makeRule('moderation', { bans: true, kicks: true })
        stub.handlers.set('kick', () => {
          throw new RconError('PLAYER_NOT_ONLINE', 'not online')
        })
        const res = await call(
          app,
          owner,
          'POST',
          `/api/servers/${id}/players/${STEAM}/kick`,
          {}
        )
        expect(res.statusCode).toBe(409)
        expect(await app.redis.get(`kick:${id}:${STEAM}`)).toBeNull()
        await expectQuiet(rule)
      })

      it('posts a scheduled kick once and nothing for its echo', async () => {
        const { id, stub, name } = await online()
        const rule = await makeRule('moderation', { bans: true, kicks: true })
        await app.db.insert(playerSession).values({
          serverId: id,
          steamId: STEAM,
          joinedAt: new Date(),
          name: 'Alex',
        })
        const res = await call(app, owner, 'POST', '/api/schedules', {
          name: 'Nudge',
          action: 'kick_player',
          params: { steamId: STEAM, reason: 'afk' },
          serverIds: [id],
          runAt: new Date(Date.now() + 1_000).toISOString(),
        })
        expect(res.statusCode, res.body).toBe(201)
        await expectPosts(rule, 1)
        const [post] = await postsOfRule(rule)
        expect(post?.body.embeds[0]?.title).toBe('Player kicked')
        expect(fieldOf(post, 'Reason')).toBe('afk')
        expect(fieldOf(post, 'Servers')).toBe(name)

        stub.gameEvent(game('player.kick'), randomUUIDv7())
        await expectQuiet(rule, 1)
      })

      it('posts a panel ban once per rule with the servers it hit', async () => {
        const first = await online()
        const second = await online()
        const outside = await online()
        const all = await makeRule('moderation', { bans: true, kicks: false })
        const scoped = await makeRule(
          'moderation',
          { bans: true, kicks: false },
          { serverIds: [first.id] }
        )
        const elsewhere = await makeRule(
          'moderation',
          { bans: true, kicks: false },
          { serverIds: [outside.id] }
        )
        const res = await call(app, owner, 'POST', '/api/bans', {
          steamId: STEAM,
          reason: 'cheating',
          scope: 'servers',
          serverIds: [first.id, second.id],
        })
        expect(res.statusCode).toBe(201)

        await expectPosts(all, 1)
        await expectPosts(scoped, 1)
        const [post] = await postsOfRule(all)
        expect(post?.body.embeds[0]?.title).toBe('Player banned')
        expect(fieldOf(post, 'Servers')?.split(', ').sort()).toEqual(
          [first.name, second.name].sort()
        )
        expect(fieldOf((await postsOfRule(scoped))[0], 'Servers')).toBe(
          first.name
        )

        first.stub.gameEvent(game('player.ban'), randomUUIDv7())
        second.stub.gameEvent(game('player.ban'), randomUUIDv7())
        await expectQuiet(all, 1)
        await expectQuiet(scoped, 1, 0)
        await expectQuiet(elsewhere, 0, 0)
      })
    })

    describe('flagged joins', () => {
      const join = (stub: StubRcon, steamId: string) => {
        stub.gameEvent(
          { name: 'player.join', steamId, displayName: 'Alex', ip: '60.0.0.1' },
          randomUUIDv7()
        )
      }

      it('fires for a flagged player and not for a clean one', async () => {
        const { stub } = await makeServer()
        const rule = await makeRule('flagged_join', {
          flags: ['new_account', 'game_bans'],
        })
        const young = '76561198000000071'
        const clean = '76561198000000072'
        const expiresAt = new Date(Date.now() + DAY_MS)
        await app.db.insert(steamProfile).values([
          {
            steamId: young,
            accountCreatedAt: new Date(Date.now() - DAY_MS),
            raw: {},
            expiresAt,
          },
          {
            steamId: clean,
            accountCreatedAt: new Date(Date.now() - 900 * DAY_MS),
            raw: {},
            expiresAt,
          },
        ])

        join(stub, clean)
        await expectQuiet(rule, 0, 700)
        join(stub, young)
        await expectPosts(rule, 1)
        const [post] = await postsOfRule(rule)
        expect(post?.body.embeds[0]?.fields).toContainEqual({
          name: 'Flags',
          value: 'new\\_account',
          inline: true,
        })
      })
    })

    it('retries a delivery that Discord rate limits', async () => {
      const { stub } = await makeServer()
      const rule = await makeRule('chat', {})
      failNext = 1
      failUrl = await tokenOf(rule)
      stub.gameEvent(
        {
          name: 'player.chat',
          steamId: STEAM,
          displayName: 'Alex',
          channel: 'global',
          message: 'retry me',
        },
        randomUUIDv7()
      )
      await expectPosts(rule, 2)
      await expectQuiet(rule, 2, 2_500)
    }, 15_000)
  })
})
