import { organization } from '@ormod/database'
import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import fp from 'fastify-plugin'
import { z } from 'zod'
import { createOwner } from '../../lib/create-owner.js'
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

const setup: FastifyPluginAsyncZod = async (fastify) => {
  const [existing] = await fastify.db
    .select({ id: organization.id })
    .from(organization)
    .limit(1)
  if (existing) return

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
        await createOwner(fastify.db, fastify.auth, request.body)
      } catch (error) {
        done = false
        throw error
      }
      return reply.code(204).send()
    }
  )
}

export default fp(setup, { name: 'setup', dependencies: ['database', 'auth'] })
