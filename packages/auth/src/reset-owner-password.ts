import { randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { member, passkey, twoFactor, user } from '@ormod/database'
import type { DbClient } from '@ormod/database'
import type { Auth } from './create-auth.js'
import { hasRole } from './permissions.js'

const generatePassword = (): string => {
  return randomBytes(18).toString('base64url')
}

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

  let target = owners[0]
  if (email) {
    // any member, so a community left without an owner can get one back
    target = rows.find((row) => {
      return row.email.toLowerCase() === email.toLowerCase()
    })
    if (!target) throw new Error(`${email} is not a member`)
  } else if (owners.length > 1) {
    const list = owners
      .map((owner) => {
        return owner.email
      })
      .join(', ')
    throw new Error(`several owners exist, pass one email: ${list}`)
  } else if (!target) {
    throw new Error('no owner exists, pass the email of a member to promote')
  }
  const { id: userId, memberId, role } = target

  const ctx = await auth.$context
  // also before the change, so a store outage fails the run before a password
  // it never prints is set
  await ctx.internalAdapter.deleteUserSessions(userId)
  const password = generatePassword()
  const hashed = await ctx.password.hash(password)
  const accounts = await ctx.internalAdapter.findAccounts(userId)
  const credential = accounts.find((a) => {
    return a.providerId === 'credential'
  })
  if (credential) {
    await ctx.internalAdapter.updateAccount(credential.id, { password: hashed })
  } else {
    await ctx.internalAdapter.linkAccount({
      accountId: userId,
      providerId: 'credential',
      password: hashed,
      userId,
    })
  }
  await ctx.internalAdapter.updateUser(userId, { mustChangePassword: true })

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
      .set({ twoFactorEnabled: false })
      .where(eq(user.id, userId))
  })
  await ctx.internalAdapter.deleteUserSessions(userId)

  return { email: target.email, password }
}
