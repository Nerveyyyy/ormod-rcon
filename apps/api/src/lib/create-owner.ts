import { randomUUIDv7 } from 'node:crypto'
import type { Auth } from '@ormod/auth'
import {
  account,
  type DbClient,
  member,
  organization,
  user,
} from '@ormod/database'

export interface NewOwner {
  communityName: string
  name: string
  email: string
  password: string
}

export const createOwner = async (
  db: DbClient,
  auth: Auth,
  input: NewOwner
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
