import { randomUUIDv7 } from 'node:crypto'
import type { Auth } from '@ormod/auth'
import type { DbClient } from '@ormod/database'
import { account, member, organization, user } from '@ormod/database'
import { organizationExists } from '../../lib/organization.js'
import type { Handler } from '../../lib/server.js'
import type { completeSetupSchema, SetupBody } from './schemas.js'

const createOwner = async (
  db: DbClient,
  auth: Auth,
  input: SetupBody
): Promise<void> => {
  const password = await (await auth.$context).password.hash(input.password)
  const userId = randomUUIDv7()
  const organizationId = randomUUIDv7()
  const now = new Date()

  await db.transaction(async (tx) => {
    await tx.insert(user).values({
      id: userId,
      name: input.name,
      email: input.email,
      emailVerified: false,
      mustChangePassword: false,
    })
    await tx.insert(account).values({
      id: randomUUIDv7(),
      accountId: userId,
      providerId: 'credential',
      userId,
      password,
    })
    // the fixed slug is unique, so a second replica's insert fails
    await tx.insert(organization).values({
      id: organizationId,
      name: input.communityName,
      slug: 'community',
      createdAt: now,
    })
    await tx.insert(member).values({
      id: randomUUIDv7(),
      organizationId,
      userId,
      role: 'owner',
      createdAt: now,
    })
  })
}

export const completeSetup: Handler<typeof completeSetupSchema> = async (
  request,
  reply
) => {
  const { db, auth, setupWindow } = request.server
  if (setupWindow.done || setupWindow.expired) return reply.callNotFound()
  setupWindow.done = true
  try {
    if (!(await organizationExists(db))) {
      await createOwner(db, auth, request.body)
      return reply.code(204).send()
    }
  } catch (err) {
    setupWindow.done = false
    // a replica that got there first holds the unique email or slug
    if (!(await organizationExists(db))) throw err
    setupWindow.done = true
  }
  return reply.callNotFound()
}
