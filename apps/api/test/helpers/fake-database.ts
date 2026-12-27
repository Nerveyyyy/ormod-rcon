import type * as Database from '@ormod/database'

// answers the boot check for an existing organization, so setup stays closed,
// and the rcon boot read of all servers
export const withOrganization = (db: object = {}): object => {
  return {
    select: () => {
      return {
        from: () => {
          return Object.assign([], {
            limit: async () => {
              return [{ id: 'org' }]
            },
            where: async () => {
              return []
            },
          })
        },
      }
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
