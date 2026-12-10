import { DrizzleQueryError } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema/index.js'

export type DbClient = ReturnType<typeof drizzle<typeof schema>>
export type DbTransaction = Parameters<
  Parameters<DbClient['transaction']>[0]
>[0]
export type PgConnection = ReturnType<typeof postgres>

export interface DatabaseHandle {
  pg: PgConnection
  db: DbClient
}

export interface CreateDbOptions {
  connectionString: string
  max?: number
  idleTimeout?: number
}

// refused, or a host name that does not resolve (a stopped compose service)
const UNREACHABLE_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN'])

export const createDatabase = async (
  opts: CreateDbOptions
): Promise<DatabaseHandle> => {
  const pg = postgres(opts.connectionString, {
    max: opts.max ?? 10,
    idle_timeout: opts.idleTimeout ?? 30,
    connect_timeout: 5,
    connection: { TimeZone: 'UTC' },
  })
  const db = drizzle(pg, { schema })

  try {
    await pg`select 1`
  } catch (err) {
    await pg.end({ timeout: 1 }).catch(() => {})
    const e = err as {
      code?: string
      address?: string
      port?: number
      hostname?: string
    }
    if (UNREACHABLE_CODES.has(e.code ?? '')) {
      const target =
        e.address && e.port
          ? `${e.address}:${e.port}`
          : (e.hostname ?? 'database')
      throw new Error(
        `cannot connect to postgres at ${target} (is it running?)`
      )
    }
    throw err
  }

  return { pg, db }
}

// drizzle wraps the driver error, so the postgres code sits on its cause
export const isUniqueViolation = (error: unknown): boolean => {
  return (
    error instanceof DrizzleQueryError &&
    error.cause instanceof postgres.PostgresError &&
    error.cause.code === '23505'
  )
}
