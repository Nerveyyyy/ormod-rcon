import { randomUUIDv7 } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/postgres-js'
import { reset, seed } from 'drizzle-seed'
import postgres from 'postgres'
import { member, organization, user } from '../schema/index.js'
import { runMigrations } from '../migrate.js'
import { assertResetAllowed } from './guard.js'

const SEED = 20_260_101
const USERS = 12
const ORG_NAME = 'Ormod'
const ORG_SLUG = 'ormod'
const schema = { user, member }

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  throw new Error('DATABASE_URL is not set')
}
const wantsReset = process.argv.includes('--reset')
if (wantsReset) {
  assertResetAllowed(connectionString)
}

await runMigrations(connectionString)

const sql = postgres(connectionString, { max: 1 })
const db = drizzle(sql)

try {
  if (wantsReset) {
    await reset(db, schema)
    console.log('reset: truncated user and member (and dependents)')
  }

  let [org] = await db
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.slug, ORG_SLUG))
    .limit(1)
  if (!org) {
    org = { id: randomUUIDv7() }
    await db.insert(organization).values({
      id: org.id,
      name: ORG_NAME,
      slug: ORG_SLUG,
      createdAt: new Date(),
    })
    console.log(`created organization ${ORG_SLUG}`)
  }

  const [existing] = await db.select({ id: user.id }).from(user).limit(1)
  if (existing) {
    console.log(
      'data already present, nothing seeded (use --reset on a local db)'
    )
  } else {
    const orgId = [org.id]
    await seed(db, schema, { seed: SEED }).refine((f) => {
      return {
        user: {
          count: USERS,
          columns: {
            name: f.fullName(),
            email: f.email(),
            image: f.default({ defaultValue: null }),
          },
          with: { member: 1 },
        },
        member: {
          columns: {
            organizationId: f.valuesFromArray({ values: orgId }),
            role: f.valuesFromArray({ values: ['owner', 'admin', 'member'] }),
          },
        },
      }
    })
    console.log(`seeded ${USERS} users and members in org ${ORG_SLUG}`)
    console.log(
      'seeded users have no password; ormod-reset-owner <email> gives one a one-time password'
    )
  }
} finally {
  await sql.end()
}
