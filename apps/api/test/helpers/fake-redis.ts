import { EventEmitter } from 'node:events'

type Done = (err: Error | null, result?: [number, number]) => void

// what the redis plugin, /ready and the rate limit store call
export const createRedisClient = () => {
  const counters = new Map<string, { count: number; expiresAt: number }>()
  const client = Object.assign(new EventEmitter(), {
    ping: async () => {
      return 'PONG'
    },
    quit: async () => {
      return 'OK'
    },
    disconnect: () => {},
    defineCommand: () => {},
    rateLimit: (
      key: string,
      timeWindow: number,
      _max: number,
      _continueExceeding: string,
      _exponentialBackoff: string,
      done: Done
    ) => {
      const now = Date.now()
      let entry = counters.get(key)
      if (!entry || entry.expiresAt <= now) {
        entry = { count: 0, expiresAt: now + timeWindow }
        counters.set(key, entry)
      }
      entry.count++
      done(null, [entry.count, entry.expiresAt - now])
    },
  })
  process.nextTick(() => {
    return client.emit('ready')
  })
  return { client, close: async () => {} }
}
