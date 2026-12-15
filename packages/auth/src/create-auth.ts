import { randomUUIDv7 } from 'node:crypto'
import { mcp } from '@better-auth/mcp'
import { passkey } from '@better-auth/passkey'
import { redisStorage } from '@better-auth/redis-storage'
import type { DbClient } from '@ormod/database'
import type { Redis } from '@ormod/redis'
import type { BetterAuthOptions, BetterAuthPlugin } from 'better-auth'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { createAuthMiddleware } from 'better-auth/api'
import { captcha, jwt, organization, twoFactor } from 'better-auth/plugins'
import { authHooks } from './hooks.js'
import { findMembership } from './membership.js'
import { ac, roles } from './permissions.js'
import { findSecondFactors, secondFactorRequired } from './second-factor.js'

export interface CreateAuthOptions {
  db: DbClient
  secret: string
  logger?: BetterAuthOptions['logger']
  baseURL: string
  trustedOrigins: string[]
  redisClient: Redis
  // the MCP server's URL; MCP stays off without it
  mcpResource?: string
  // Cloudflare Turnstile secret; email sign-in and sign-up need a token while
  // it is set
  turnstileSecretKey?: string
  // secure cookies and rate limiting; false only for local development
  secure?: boolean
}

// what an MCP client needs to act as the user through the dashboard API
export const MCP_SCOPE = 'dashboard'

export const authBaseOptions = {
  appName: 'ormod-rcon',
  // sign-up needs an invitation, which the before hook checks
  emailAndPassword: {
    enabled: true,
  },
  user: {
    additionalFields: {
      mustChangePassword: {
        type: 'boolean',
        required: false,
        defaultValue: false,
        input: false,
      },
    },
    // this only applies to unverified users, and no mail ever verifies one
    changeEmail: { enabled: true, updateEmailWithoutVerification: true },
  },
  // There is one community, so organization lifecycle paths stay off. An
  // invited sign-up joins in the after hook, so accepting, rejecting and
  // reading an invitation stay off too: an email changes without
  // verification, and those paths would let any member claim a link. The
  // email flows (the app sends no mail) and social account linking (no
  // providers) stay off as well. The rest are paths neither the dashboard nor
  // an MCP client calls.
  disabledPaths: [
    '/organization/create',
    '/organization/delete',
    '/organization/set-active',
    '/organization/get-organization',
    '/organization/get-full-organization',
    '/organization/list',
    '/organization/accept-invitation',
    '/organization/get-invitation',
    '/organization/reject-invitation',
    '/organization/get-active-member',
    '/organization/check-slug',
    '/organization/leave',
    '/organization/list-user-invitations',
    '/organization/has-permission',
    // a session JWT is no MCP token, so nothing needs one
    '/token',
    '/request-password-reset',
    '/reset-password',
    '/send-verification-email',
    '/verify-email',
    '/link-social',
    '/list-accounts',
    '/unlink-account',
    '/sign-in/social',
    '/refresh-token',
    '/get-access-token',
    '/account-info',
    '/verify-password',
    '/update-session',
    '/update-user',
    '/delete-user',
    '/delete-user/callback',
    '/list-sessions',
    '/revoke-session',
    '/revoke-sessions',
    '/revoke-other-sessions',
    '/two-factor/get-totp-uri',
    '/two-factor/send-otp',
    '/two-factor/verify-otp',
    '/two-factor/generate-backup-codes',
    '/passkey/update-passkey',
    '/oauth2/continue',
    '/oauth2/introspect',
    '/oauth2/userinfo',
    '/oauth2/end-session',
    '/oauth2/end-session/confirm',
    '/oauth2/create-client',
    '/oauth2/get-client',
    '/oauth2/public-client-prelogin',
    '/oauth2/get-clients',
    '/oauth2/update-client',
    '/oauth2/client/rotate-secret',
    '/oauth2/client/rotate-keys',
    '/oauth2/delete-client',
    '/oauth2/get-consent',
    '/oauth2/get-consents',
    '/oauth2/update-consent',
    '/oauth2/delete-consent',
  ],
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    // the OAuth provider refuses to start without sessions in the database
    storeSessionInDatabase: true,
  },
  rateLimit: {
    storage: 'secondary-storage',
    window: 60,
    max: 100,
  },
  advanced: {
    cookiePrefix: 'ormod',
    database: {
      generateId: () => {
        return randomUUIDv7()
      },
    },
  },
} satisfies Partial<BetterAuthOptions>

// Tells the code step what else it may offer. Listed after twoFactor, which
// answers a correct password with the challenge this adds to.
const challengeOptions = (db: DbClient) => {
  return {
    id: 'challenge-options',
    hooks: {
      after: [
        {
          matcher: (ctx) => {
            return ctx.path === '/sign-in/email'
          },
          handler: createAuthMiddleware(async (ctx) => {
            const challenge = ctx.context.returned as
              | { twoFactorRedirect?: boolean }
              | undefined
            if (!challenge?.twoFactorRedirect) {
              return
            }
            const found = await ctx.context.internalAdapter.findUserByEmail(
              ctx.body.email
            )
            if (!found) {
              return
            }
            const { id } = found.user
            const membership = await findMembership(db, id)
            const { passkey } = await findSecondFactors(db, id)
            const required =
              membership !== null &&
              (await secondFactorRequired(db, membership.organizationId))
            return ctx.json({ ...challenge, passkey, trustDevice: !required })
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin
}

export const createAuth = (opts: CreateAuthOptions) => {
  const secure = opts.secure ?? true
  return betterAuth({
    ...authBaseOptions,
    rateLimit: { ...authBaseOptions.rateLimit, enabled: secure },
    advanced: { ...authBaseOptions.advanced, useSecureCookies: secure },
    database: drizzleAdapter(opts.db, { provider: 'pg' }),
    hooks: authHooks(opts.db),
    secret: opts.secret,
    logger: opts.logger,
    baseURL: opts.baseURL,
    trustedOrigins: opts.trustedOrigins,
    secondaryStorage: redisStorage({
      client: opts.redisClient,
      keyPrefix: 'better-auth:',
    }),
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const membership = await findMembership(opts.db, session.userId)
            return {
              data: {
                ...session,
                activeOrganizationId: membership?.organizationId ?? null,
              },
            }
          },
        },
      },
    },
    // inline, so the plugin types reach the session type
    plugins: [
      organization({
        ac,
        roles,
        allowUserToCreateOrganization: false,
        schema: {
          invitation: {
            additionalFields: {
              // ServerGrant[], copied into server_access on sign-up
              serverRoles: { type: 'json', required: false },
            },
          },
        },
      }),
      twoFactor(),
      challengeOptions(opts.db),
      passkey({ rpName: 'ORMOD RCON' }),
      ...(opts.turnstileSecretKey
        ? [
            captcha({
              provider: 'cloudflare-turnstile',
              secretKey: opts.turnstileSecretKey,
              endpoints: ['/sign-in/email', '/sign-up/email'],
            }),
          ]
        : []),
      ...(opts.mcpResource
        ? [
            jwt({ disableSettingJwtHeader: true }),
            mcp({
              resource: opts.mcpResource,
              scopes: [
                'openid',
                'profile',
                'email',
                'offline_access',
                MCP_SCOPE,
              ],
              loginPage: '/login',
              consentPage: '/oauth/consent',
              // clients register themselves; only the user's consent gets
              // one a token
              allowDynamicClientRegistration: true,
              allowUnauthenticatedClientRegistration: true,
              clientRegistrationDefaultApplicationType: 'infer',
              // a forced password change comes before any client gets a code
              postLogin: {
                page: '/login',
                consentReferenceId: () => {
                  return undefined
                },
                shouldRedirect: ({ user }) => {
                  return user.mustChangePassword === true
                },
              },
            }),
          ]
        : []),
    ],
  })
}

export type Auth = ReturnType<typeof createAuth>
export type Session = Auth['$Infer']['Session']

const authConfig = () => {
  return createAuth({
    db: {} as never,
    secret: 'cli-generate-only',
    baseURL: 'http://localhost',
    trustedOrigins: [],
    redisClient: {} as never,
    mcpResource: 'http://localhost/mcp',
  })
}

export default authConfig
