import { randomBytes, randomUUIDv7 } from 'node:crypto'
import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import { createServer } from 'node:net'
import type { OAuthClientProvider } from '@modelcontextprotocol/client'
import {
  Client,
  StreamableHTTPClientTransport,
  UnauthorizedError,
} from '@modelcontextprotocol/client'
import { resetOwnerPassword } from '@ormod/auth'
import {
  auditLog,
  eq,
  organization,
  organizationSettings,
  server,
} from '@ormod/database'
import { symmetricEncrypt } from 'better-auth/crypto'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Containers } from '../helpers/integration.js'
import {
  bootApp,
  cookieOf,
  createAccount,
  grant,
  setAppEnv,
  signIn,
  startContainers,
  TEST_PASSWORD,
} from '../helpers/integration.js'
import { addPasskey, signInWithPasskey } from '../helpers/passkey.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const REDIRECT = 'http://127.0.0.1:8976/callback'

// fetch refuses low ports, and the OS can hand one out when its range starts low
const freePort = async (): Promise<number> => {
  const server = createServer()
  await once(server.listen(0, '127.0.0.1'), 'listening')
  const { port } = server.address() as AddressInfo
  if (port >= 20_000) {
    await new Promise((resolve) => {
      return server.close(resolve)
    })
    return port
  }
  const next = await freePort()
  server.close()
  return next
}

// What an MCP client keeps between runs, held in memory.
const memoryProvider = () => {
  const saved: {
    client?: Awaited<ReturnType<OAuthClientProvider['clientInformation']>>
    tokens?: Awaited<ReturnType<OAuthClientProvider['tokens']>>
    verifier?: string
    authorizationUrl?: URL
  } = {}
  const provider: OAuthClientProvider = {
    redirectUrl: REDIRECT,
    // no application_type, like the loopback clients that leave it out
    clientMetadata: {
      client_name: 'Test Client',
      redirect_uris: [REDIRECT],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    },
    clientInformation: () => {
      return saved.client
    },
    saveClientInformation: (info) => {
      saved.client = info
    },
    tokens: () => {
      return saved.tokens
    },
    saveTokens: (tokens) => {
      saved.tokens = tokens
    },
    redirectToAuthorization: (url) => {
      saved.authorizationUrl = url
    },
    saveCodeVerifier: (verifier) => {
      saved.verifier = verifier
    },
    codeVerifier: () => {
      return saved.verifier ?? ''
    },
  }
  return { provider, saved }
}

describe('mcp', () => {
  let containers: Containers
  let app: FastifyInstance
  let url = ''
  let ownerCookie = ''
  const stubs = stubFactory()

  const cookieFor = async (email: string, password: string) => {
    const { res, cookie } = await signIn(app, email, password)
    expect(res.statusCode).toBe(200)
    return cookie
  }

  // the browser half: the signed-in user consents and the client gets a code
  const consent = async (authorizationUrl: URL, cookie: string) => {
    const authorize = await app.inject({
      url: authorizationUrl.pathname + authorizationUrl.search,
      headers: { cookie },
    })
    expect(authorize.statusCode).toBe(302)
    const page = new URL(authorize.headers.location as string, url)
    expect(page.pathname).toBe('/oauth/consent')
    const accepted = await app.inject({
      method: 'POST',
      url: '/api/auth/oauth2/consent',
      headers: { cookie },
      payload: { accept: true, oauth_query: page.search.slice(1) },
    })
    expect(accepted.statusCode).toBe(200)
    const back = new URL(accepted.json().url)
    expect(back.origin + back.pathname).toBe(REDIRECT)
    return back.searchParams
  }

  // the client side up to the token: discovery, registration and PKCE
  const authorize = async (cookie: string, scope?: string) => {
    const { provider, saved } = memoryProvider()
    const endpoint = new URL(`${url}/mcp`)
    const first = new StreamableHTTPClientTransport(endpoint, {
      authProvider: provider,
    })
    await expect(
      new Client({ name: 'test', version: '1' }).connect(first)
    ).rejects.toBeInstanceOf(UnauthorizedError)
    const authorizationUrl = saved.authorizationUrl as URL
    expect(authorizationUrl).toBeDefined()
    if (scope) authorizationUrl.searchParams.set('scope', scope)
    await first.finishAuth(await consent(authorizationUrl, cookie))
    return { provider, saved, endpoint }
  }

  // the client side up to the browser step, without consenting
  const startAuthorization = async () => {
    const { provider, saved } = memoryProvider()
    await expect(
      new Client({ name: 'test', version: '1' }).connect(
        new StreamableHTTPClientTransport(new URL(`${url}/mcp`), {
          authProvider: provider,
        })
      )
    ).rejects.toBeInstanceOf(UnauthorizedError)
    return saved.authorizationUrl as URL
  }

  const probe = (token: string) => {
    return app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/json, text/event-stream',
      },
      payload: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
    })
  }

  const connect = async (cookie: string) => {
    const { provider, saved, endpoint } = await authorize(cookie)
    const client = new Client({ name: 'test', version: '1' })
    await client.connect(
      new StreamableHTTPClientTransport(endpoint, { authProvider: provider })
    )
    return { client, token: saved.tokens?.access_token ?? '' }
  }

  beforeAll(async () => {
    containers = await startContainers()

    const port = await freePort()
    url = `http://127.0.0.1:${port}`
    setAppEnv({
      DATABASE_URL: containers.databaseUrl,
      REDIS_URL: containers.redisUrl,
      PUBLIC_URL: url,
      MCP_ENABLED: 'true',
    })

    app = await bootApp({ createRcon: stubs.createRcon })
    await app.listen({ host: '127.0.0.1', port })

    await createAccount(app, {
      email: 'admin@ormod.local',
      password: TEST_PASSWORD,
    })
    const memberId = await createAccount(app, {
      email: 'mcp.member@example.com',
      password: 'member-pass-123',
      role: 'member',
      name: 'Mcp Member',
    })
    await grant(app, memberId, [{ serverId: null, role: 'viewer' }])
    ownerCookie = await cookieFor('admin@ormod.local', TEST_PASSWORD)
  }, 180_000)

  afterAll(async () => {
    delete process.env.MCP_ENABLED
    await app?.close()
  })

  it('serves the discovery documents as json', async () => {
    const resource = await app.inject(
      '/.well-known/oauth-protected-resource/mcp'
    )
    expect(resource.statusCode).toBe(200)
    expect(resource.json()).toMatchObject({
      resource: `${url}/mcp`,
      authorization_servers: [`${url}/api/auth`],
    })
    const server = await app.inject(
      '/.well-known/oauth-authorization-server/api/auth'
    )
    expect(server.statusCode).toBe(200)
    expect(server.json()).toMatchObject({
      issuer: `${url}/api/auth`,
      registration_endpoint: `${url}/api/auth/oauth2/register`,
      code_challenge_methods_supported: ['S256'],
    })
    const openid = await app.inject(
      '/api/auth/.well-known/openid-configuration'
    )
    expect(openid.json()).toMatchObject({ issuer: `${url}/api/auth` })
    const unknown = await app.inject('/.well-known/nothing-here')
    expect(unknown.statusCode).toBe(404)
    const clients = await app.inject('/api/auth/oauth2/get-clients')
    expect(clients.statusCode).toBe(404)
  })

  it('gives the dashboard the address to connect to', async () => {
    const res = await app.inject({
      url: '/api/community',
      headers: { cookie: ownerCookie },
    })
    expect(res.json().mcpUrl).toBe(`${url}/mcp`)
  })

  it('challenges a call without a token', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/mcp',
      payload: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
    })
    expect(res.statusCode).toBe(401)
    expect(res.headers['www-authenticate']).toContain(
      `resource_metadata="${url}/.well-known/oauth-protected-resource/mcp"`
    )
  })

  it('grants the dashboard scope to a client that asks for it', async () => {
    const { client, token } = await connect(ownerCookie)
    await client.close()
    const claims = JSON.parse(
      Buffer.from(token.split('.')[1] ?? '', 'base64url').toString()
    )
    expect(claims.scope.split(' ')).toContain('dashboard')
  })

  it('refuses a token without the dashboard scope', async () => {
    const { saved } = await authorize(ownerCookie, 'openid offline_access')
    const res = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: `Bearer ${saved.tokens?.access_token}`,
        accept: 'application/json, text/event-stream',
      },
      payload: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
    })
    expect(res.statusCode).toBe(403)
    expect(res.headers['www-authenticate']).toContain('insufficient_scope')
  })

  it('accepts the token on /mcp only', async () => {
    const { client, token } = await connect(ownerCookie)
    await client.close()
    const res = await app.inject({
      method: 'GET',
      url: '/api/docs/json',
      headers: { authorization: `Bearer ${token}` },
    })
    expect(res.statusCode).toBe(401)
  })

  it('cuts the client off when the consenting session ends', async () => {
    const cookie = await cookieFor('mcp.member@example.com', 'member-pass-123')
    const { client, token } = await connect(cookie)
    await client.close()
    await app.inject({
      method: 'POST',
      url: '/api/auth/sign-out',
      headers: { cookie },
    })
    const res = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/json, text/event-stream',
      },
      payload: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
    })
    expect(res.statusCode).toBe(401)
  })

  it('runs a tool as the consenting member', async () => {
    const [other] = await app.db
      .insert(organization)
      .values({
        id: randomUUIDv7(),
        name: 'Other',
        slug: 'other',
        createdAt: new Date(),
      })
      .returning({ id: organization.id })
    const [own] = await app.db
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.slug, 'ormod'))
    await app.db.insert(server).values([
      {
        id: randomUUIDv7(),
        organizationId: own?.id ?? '',
        name: 'Mine',
        host: 'mine.example.com',
        port: 27_015,
        password: 'pw',
      },
      {
        id: randomUUIDv7(),
        organizationId: other?.id ?? '',
        name: 'Theirs',
        host: 'theirs.example.com',
        port: 27_015,
        password: 'pw',
      },
    ])
    const cookie = await cookieFor('mcp.member@example.com', 'member-pass-123')
    const { client } = await connect(cookie)
    const result = await client.callTool({
      name: 'listServers',
      arguments: {},
    })
    await client.close()
    expect(result.isError).toBeFalsy()
    const [part] = result.content as { type: string; text: string }[]
    const page = JSON.parse(part?.text ?? '{}') as {
      items: { name: string }[]
    }
    expect(
      page.items.map((item) => {
        return item.name
      })
    ).toEqual(['Mine'])
  })

  it('audits a game action as an mcp call', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/servers',
      headers: { cookie: ownerCookie },
      payload: {
        name: 'Announced',
        host: 'announced.example.com',
        port: 27_015,
        password: 'pw',
      },
    })
    expect(created.statusCode).toBe(201)
    const { id } = created.json()
    const stub = stubs.latest('announced.example.com')!
    stub.handlers.set('getplayers', () => {
      return { players: [] }
    })
    stub.becomeReady()
    await vi.waitFor(() => {
      expect(app.rcon.status(id).state).toBe('online')
    })

    const { client } = await connect(ownerCookie)
    const result = await client.callTool({
      name: 'sendAnnouncement',
      arguments: { params: { serverId: id }, body: { message: 'hello' } },
    })
    await client.close()
    expect(result.isError).toBeFalsy()
    expect(stub.sent).toContainEqual({
      cmd: 'announce',
      data: { message: 'hello' },
    })
    await vi.waitFor(async () => {
      const [row] = await app.db
        .select()
        .from(auditLog)
        .where(eq(auditLog.action, 'server.announce'))
      expect(row).toMatchObject({
        actorType: 'mcp',
        channel: 'mcp',
        serverId: id,
        details: { serverId: id, message: 'hello' },
      })
    })
  })

  it('cuts the client off when the user changes their password', async () => {
    await createAccount(app, {
      email: 'mcp.changer@example.com',
      password: 'changer-pass-123',
      role: 'member',
    })
    const cookie = await cookieFor(
      'mcp.changer@example.com',
      'changer-pass-123'
    )
    const { client, token } = await connect(cookie)
    await client.close()
    expect((await probe(token)).statusCode).toBe(200)
    const changed = await app.inject({
      method: 'POST',
      url: '/api/auth/change-password',
      headers: { cookie },
      payload: {
        currentPassword: 'changer-pass-123',
        newPassword: 'changer-pass-456',
      },
    })
    expect(changed.statusCode).toBe(200)
    expect((await probe(token)).statusCode).toBe(401)
  })

  it('cuts the client off when the owner password is reset', async () => {
    await createAccount(app, {
      email: 'mcp.owner2@example.com',
      password: 'owner2-pass-123',
      role: 'owner',
    })
    const cookie = await cookieFor('mcp.owner2@example.com', 'owner2-pass-123')
    const { client, token } = await connect(cookie)
    await client.close()
    expect((await probe(token)).statusCode).toBe(200)
    await resetOwnerPassword(app.auth, app.db, 'mcp.owner2@example.com')
    expect((await probe(token)).statusCode).toBe(401)
  })

  it('sends a forced-password user to change it before consent', async () => {
    await createAccount(app, {
      email: 'mcp.forced@example.com',
      password: 'forced-pass-123',
      role: 'member',
      mustChangePassword: true,
    })
    const cookie = await cookieFor('mcp.forced@example.com', 'forced-pass-123')
    const authorizationUrl = await startAuthorization()
    const authorize = await app.inject({
      url: authorizationUrl.pathname + authorizationUrl.search,
      headers: { cookie },
    })
    expect(authorize.statusCode).toBe(302)
    const login = new URL(authorize.headers.location as string, url)
    expect(login.pathname).toBe('/login')

    const consented = await app.inject({
      method: 'POST',
      url: '/api/auth/oauth2/consent',
      headers: { cookie },
      payload: { accept: true, oauth_query: login.search.slice(1) },
    })
    expect(consented.statusCode).toBe(403)
    expect(consented.json().code).toBe('PASSWORD_CHANGE_REQUIRED')

    const changed = await app.inject({
      method: 'POST',
      url: '/api/auth/change-password',
      headers: { cookie },
      payload: {
        currentPassword: 'forced-pass-123',
        newPassword: 'forced-pass-456',
        oauth_query: login.search.slice(1),
      },
    })
    expect(changed.statusCode).toBe(200)
    expect(new URL(changed.json().url, url).pathname).toBe('/oauth/consent')
  })

  it('resumes the authorization after the two-factor step', async () => {
    const { twoFactor, user } = await import('@ormod/database')
    const [member] = await app.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, 'mcp.member@example.com'))
    const secret = 'totp-secret-for-the-mcp-test'
    const key = (await app.auth.$context).secretConfig as Parameters<
      typeof symmetricEncrypt
    >[0]['key']
    await app.db.insert(twoFactor).values({
      id: randomBytes(8).toString('hex'),
      userId: member?.id ?? '',
      secret: await symmetricEncrypt({ key, data: secret }),
      backupCodes: await symmetricEncrypt({ key, data: '[]' }),
      verified: true,
    })
    await app.db
      .update(user)
      .set({ twoFactorEnabled: true })
      .where(eq(user.id, member?.id ?? ''))

    const { provider, saved } = memoryProvider()
    await expect(
      new Client({ name: 'test', version: '1' }).connect(
        new StreamableHTTPClientTransport(new URL(`${url}/mcp`), {
          authProvider: provider,
        })
      )
    ).rejects.toBeInstanceOf(UnauthorizedError)
    const authorizationUrl = saved.authorizationUrl as URL
    const authorize = await app.inject(
      authorizationUrl.pathname + authorizationUrl.search
    )
    const login = new URL(authorize.headers.location as string, url)
    expect(login.pathname).toBe('/login')
    const oauthQuery = login.search.slice(1)

    const signedIn = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      payload: {
        email: 'mcp.member@example.com',
        password: 'member-pass-123',
        oauth_query: oauthQuery,
      },
    })
    expect(signedIn.json().twoFactorRedirect).toBe(true)
    const api = app.auth.api as unknown as {
      generateTOTP: (input: {
        body: { secret: string }
      }) => Promise<{ code: string }>
    }
    const verified = await app.inject({
      method: 'POST',
      url: '/api/auth/two-factor/verify-totp',
      headers: { cookie: cookieOf(signedIn.headers['set-cookie']) },
      payload: {
        code: (await api.generateTOTP({ body: { secret } })).code,
        oauth_query: oauthQuery,
      },
    })
    expect(verified.statusCode).toBe(200)
    expect(verified.json().url).toMatch(/^\/oauth\/consent\?/)
  })

  describe('with a second factor required', () => {
    const email = 'mcp.admin@example.com'
    const password = 'mcp-admin-pass-123'
    let adminId = ''

    const requireSecondFactor = async (on: boolean) => {
      const [own] = await app.db
        .select({ id: organization.id })
        .from(organization)
        .where(eq(organization.slug, 'ormod'))
      const values = {
        organizationId: own?.id ?? '',
        newAccountDays: 30,
        alertCount: 3,
        alertWindowDays: 7,
        requireSecondFactor: on,
      }
      await app.db
        .insert(organizationSettings)
        .values(values)
        .onConflictDoUpdate({
          target: organizationSettings.organizationId,
          set: values,
        })
    }

    beforeAll(async () => {
      adminId = await createAccount(app, { email, password, role: 'admin' })
    })

    afterAll(async () => {
      await requireSecondFactor(false)
    })

    it('lets a client of a view-only member read and not write', async () => {
      const { client } = await connect(await cookieFor(email, password))
      await requireSecondFactor(true)
      const read = await client.callTool({ name: 'listServers', arguments: {} })
      expect(read.isError).toBeFalsy()
      const write = await client.callTool({
        name: 'createPlayerNote',
        arguments: {
          params: { steamId: '76561198000000001' },
          body: { body: 'hello' },
        },
      })
      await client.close()
      expect(write.isError).toBe(true)
      const [part] = write.content as { text: string }[]
      expect(JSON.parse(part?.text ?? '{}').code).toBe('SECOND_FACTOR_REQUIRED')
    })

    it('resumes the authorization after the passkey step', async () => {
      await requireSecondFactor(true)
      const key = await addPasskey(app, adminId)
      const authorizationUrl = await startAuthorization()
      const authorize = await app.inject(
        authorizationUrl.pathname + authorizationUrl.search
      )
      const login = new URL(authorize.headers.location as string, url)
      expect(login.pathname).toBe('/login')
      const oauthQuery = login.search.slice(1)

      const signedIn = await app.inject({
        method: 'POST',
        url: '/api/auth/sign-in/email',
        payload: { email, password, oauth_query: oauthQuery },
      })
      // no redirect into the OAuth flow without the passkey
      expect(signedIn.json()).toEqual({ passkeyRequired: true })

      const { res } = await signInWithPasskey(app, key, {
        oauth_query: oauthQuery,
      })
      expect(res.statusCode).toBe(200)
      expect(res.json().url).toMatch(/^\/oauth\/consent\?/)
    })
  })

  it('refuses to start on plain http away from localhost', async () => {
    setAppEnv({
      DATABASE_URL: containers.databaseUrl,
      REDIS_URL: containers.redisUrl,
      PUBLIC_URL: 'http://rcon.lan:3000',
      MCP_ENABLED: 'true',
    })
    await expect(bootApp()).rejects.toThrow('MCP resource URL must use HTTPS')
  })
})
