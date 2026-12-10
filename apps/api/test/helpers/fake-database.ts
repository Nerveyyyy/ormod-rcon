import type * as Database from '@ormod/database'

// the db a unit test hands to buildApi, which createDatabase then returns
export const holder: { db: unknown } = { db: {} }

export const fakeDatabase = (actual: typeof Database) => {
  return {
    ...actual,
    runMigrations: async () => {},
    createDatabase: async () => {
      return { db: holder.db, pg: { end: async () => {} } }
    },
  }
}
