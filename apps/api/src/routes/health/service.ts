import type { Handler } from '../../lib/server.js'
import type { getHealthSchema } from './schemas.js'

export const getHealth: Handler<typeof getHealthSchema> = async () => {
  return { status: 'ok' as const, uptime: process.uptime() }
}
