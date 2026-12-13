import fp from 'fastify-plugin'
import { SetupExpired, SetupRequired } from '../../lib/errors.js'
import { organizationExists } from '../../lib/organization.js'

const SETUP_WINDOW_MS = 1_800_000

declare module 'fastify' {
  interface FastifyInstance {
    // POST /api/setup reads and closes it
    setupWindow: { done: boolean; expired: boolean }
  }
}

export default fp(
  async (fastify) => {
    const setupWindow = { done: false, expired: false }
    fastify.decorate('setupWindow', setupWindow)
    if (await organizationExists(fastify.db)) {
      setupWindow.done = true
      return
    }

    const timer = setTimeout(() => {
      setupWindow.expired = true
      fastify.log.warn('setup window closed, restart the api to finish setup')
    }, SETUP_WINDOW_MS)
    timer.unref()
    fastify.addHook('onClose', async () => {
      clearTimeout(timer)
    })
    fastify.log.warn(
      { url: `${fastify.config.PUBLIC_URL}/setup` },
      'setup is open for 30 minutes'
    )

    fastify.addHook('onRequest', async (request) => {
      if (setupWindow.done || request.method !== 'GET') return
      if (request.url.split('?')[0] !== '/api/auth/get-session') return
      if (await organizationExists(fastify.db)) {
        setupWindow.done = true
        return
      }
      throw setupWindow.expired ? new SetupExpired() : new SetupRequired()
    })
  },
  {
    name: 'setup-window',
    dependencies: ['@fastify/env', 'database'],
  }
)
