import { randomBytes, randomUUIDv7 } from 'node:crypto'
import {
  account,
  and,
  eq,
  member,
  passkey,
  twoFactor,
  user,
} from '@ormod/database'
import type { DbClient } from '@ormod/database'
import type { Auth } from './create-auth.js'
import { hasRole } from './permissions.js'

export interface OwnerReset {
  email: string
  password: string
}

export const resetOwnerPassword = async (
  auth: Auth,
  db: DbClient,
  email?: string
): Promise<OwnerReset> => {
  const rows = await db
    .select({
      id: user.id,
      email: user.email,
      role: member.role,
      memberId: member.id,
    })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
  const owners = rows.filter((row) => {
    return hasRole(row.role, 'owner')
  })

  if (!email && owners.length > 1) {
    const list = owners
      .map((owner) => {
        return owner.email
      })
      .join(', ')
    throw new Error(`several owners exist, pass one email: ${list}`)
  }
  // any member, so a community left without an owner can get one back
  const target = email
    ? rows.find((row) => {
        return row.email.toLowerCase() === email.toLowerCase()
      })
    : owners[0]
  if (!target) {
    throw new Error(
      email
        ? `${email} is not a member`
        : 'no owner exists, pass the email of a member to promote'
    )
  }
  const { id: userId, memberId, role } = target

  const ctx = await auth.$context
  const password = randomBytes(18).toString('base64url')
  const hashed = await ctx.password.hash(password)

  // one transaction, so a failure leaves the old password in effect instead of
  // a new one that is never printed
  await db.transaction(async (tx) => {
    if (!hasRole(role, 'owner')) {
      await tx
        .update(member)
        .set({ role: 'owner' })
        .where(eq(member.id, memberId))
    }
    await tx.delete(twoFactor).where(eq(twoFactor.userId, userId))
    await tx.delete(passkey).where(eq(passkey.userId, userId))
    await tx
      .update(user)
      .set({ twoFactorEnabled: false, mustChangePassword: true })
      .where(eq(user.id, userId))
    const [credential] = await tx
      .update(account)
      .set({ password: hashed })
      .where(
        and(eq(account.userId, userId), eq(account.providerId, 'credential'))
      )
      .returning({ id: account.id })
    if (!credential) {
      await tx.insert(account).values({
        id: randomUUIDv7(),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: hashed,
      })
    }
    // last, so a store outage rolls the change back
    await ctx.internalAdapter.deleteUserSessions(userId)
  })

  return { email: target.email, password }
}
