import helmet from '@fastify/helmet'
import type { FastifyInstance } from 'fastify'

const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com'

export const autoConfig = (fastify: FastifyInstance) => {
  const captcha =
    fastify.config.TURNSTILE_SITE_KEY && fastify.config.TURNSTILE_SECRET_KEY
  return {
    contentSecurityPolicy: {
      directives: {
        upgradeInsecureRequests: null,
        ...(captcha && {
          scriptSrc: ["'self'", TURNSTILE_ORIGIN],
          frameSrc: ["'self'", TURNSTILE_ORIGIN],
        }),
      },
    },
  }
}

export default helmet
