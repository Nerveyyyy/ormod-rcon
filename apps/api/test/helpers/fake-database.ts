import type * as Database from '@ormod/database'

// answers the boot check for an existing organization, so setup stays closed
export const withOrganization = (db: object = {}): object => {
  return {
    select: () => {
      return { from: () => ({ limit: async () => [{ id: 'org' }] }) }
    },
    ...db,
  }
}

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
