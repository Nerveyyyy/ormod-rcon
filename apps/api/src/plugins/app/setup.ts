import { randomUUIDv7 } from 'node:crypto'
import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import type { Auth } from '@ormod/auth'
import type { DbClient } from '@ormod/database'
import { account, member, organization, user } from '@ormod/database'
import fp from 'fastify-plugin'
import { z } from 'zod'
import { SetupExpired, SetupRequired } from '../../lib/errors.js'

const SETUP_WINDOW_MS = 1_800_000

// postgres rejects a NUL in text
const name = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((value) => {
    return !value.includes('\0')
  })

const SetupBody = z.object({
  communityName: name,
  name,
  email: z.email().toLowerCase(),
  password: z.string().min(8).max(128),
})

interface NewOwner {
  communityName: string
  name: string
  email: string
  password: string
}

const createOwner = async (
  db: DbClient,
  auth: Auth,
  input: NewOwner
): Promise<void> => {
  const password = await (await auth.$context).password.hash(input.password)
  const userId = randomUUIDv7()
  const organizationId = randomUUIDv7()
  const now = new Date()

  await db.transaction(async (tx) => {
    await tx.insert(user).values({
      id: userId,
      name: input.name,
      email: input.email,
      emailVerified: false,
      mustChangePassword: false,
    })
    await tx.insert(account).values({
      id: randomUUIDv7(),
      accountId: userId,
      providerId: 'credential',
      userId,
      password,
    })
    // the fixed slug is unique, so a second replica's insert fails
    await tx.insert(organization).values({
      id: organizationId,
      name: input.communityName,
      slug: 'community',
      createdAt: now,
    })
    await tx.insert(member).values({
      id: randomUUIDv7(),
      organizationId,
      userId,
      role: 'owner',
      createdAt: now,
    })
  })
}

const setup: FastifyPluginAsyncZod = async (fastify) => {
  // another replica can finish setup, so the table decides, not this process
  const organizationExists = async (): Promise<boolean> => {
    const [row] = await fastify.db
      .select({ id: organization.id })
      .from(organization)
      .limit(1)
    return row !== undefined
  }
  if (await organizationExists()) return

  let done = false
  let expired = false
  const timer = setTimeout(() => {
    expired = true
    fastify.log.warn('setup window closed, restart the api to finish setup')
  }, SETUP_WINDOW_MS)
  timer.unref()
  fastify.addHook('onClose', async () => {
    clearTimeout(timer)
  })
  fastify.log.warn(
    `setup is open for 30 minutes at ${fastify.config.PUBLIC_URL}/setup`
  )

  fastify.addHook('onRequest', async (request) => {
    if (done || request.method !== 'GET') return
    if (request.url.split('?')[0] !== '/api/auth/get-session') return
    if (await organizationExists()) {
      done = true
      return
    }
    throw expired ? new SetupExpired() : new SetupRequired()
  })

  fastify.post(
    '/api/setup',
    {
      schema: { hide: true, body: SetupBody },
      config: {
        public: true,
        rateLimit: { max: 5, timeWindow: '1 minute' },
      },
    },
    async (request, reply) => {
      if (done || expired) return reply.callNotFound()
      done = true
      try {
        if (!(await organizationExists())) {
          await createOwner(fastify.db, fastify.auth, request.body)
          return reply.code(204).send()
        }
      } catch (error) {
        done = false
        // a replica that got there first holds the unique email or slug
        if (!(await organizationExists())) throw error
        done = true
      }
      return reply.callNotFound()
    }
  )
}

export default fp(setup, { name: 'setup', dependencies: ['database', 'auth'] })
