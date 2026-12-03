import { fileURLToPath } from 'node:url'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import { describe, expect, it } from 'vitest'

const migrationsFolder = fileURLToPath(
  new URL('../migrations', import.meta.url)
)

describe('auth schema migrations', () => {
  it('add the unique member index the generator cannot declare', () => {
    const statements = readMigrationFiles({ migrationsFolder }).flatMap(
      (migration) => {
        return migration.sql.map((statement) => {
          return statement.trim()
        })
      }
    )
    expect(statements).toContainEqual(
      expect.stringContaining(
        'CREATE UNIQUE INDEX "member_organizationId_userId_uidx" ON "member" USING btree ("organization_id","user_id")'
      )
    )
  })
})
