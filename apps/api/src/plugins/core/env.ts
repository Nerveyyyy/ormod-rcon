import env from '@fastify/env'
import { z } from 'zod'

// @fastify/env validates and coerces with Ajv, so this has to stay
// expressible as plain JSON Schema: no transforms or refinements.
const schema = z.object({
  HOST: z.string().default('127.0.0.1'),
  NODE_ENV: z.string().optional(),
  PORT: z.number().default(3000),
  LOG_LEVEL: z.string().default('info'),
  PUBLIC_URL: z.string().regex(/^https?:\/\/[^/\s]+/),
  TRUSTED_PROXIES: z.string().optional(),
  CLIENT_IP_HEADER: z.string().optional(),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  BETTER_AUTH_SECRET: z.string().min(32),
  ORMOD_SECRET_KEY: z.string().min(1),
  MCP_ENABLED: z.boolean().default(false),
  STEAM_API_KEY: z.string().optional(),
  TURNSTILE_SITE_KEY: z.string().optional(),
  TURNSTILE_SECRET_KEY: z.string().optional(),
  IP_LOOKUP_ENABLED: z.boolean().default(false),
  IP_LOOKUP_API_KEY: z.string().optional(),
  METRICS_RAW_RETENTION_HOURS: z.int().positive().default(6),
  METRICS_FINE_RETENTION_HOURS: z.int().positive().default(24),
})

type Config = z.output<typeof schema>

declare module 'fastify' {
  interface FastifyInstance {
    config: Config
  }
}

export const autoConfig = () => {
  return {
    confKey: 'config',
    schema: z.toJSONSchema(schema, { target: 'draft-7', io: 'input' }),
    dotenv: false,
    data: process.env,
  }
}

export default env
