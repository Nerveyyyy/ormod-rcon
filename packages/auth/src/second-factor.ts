import type { DbClient } from '@ormod/database'
import { eq, organizationSettings, passkey, user } from '@ormod/database'
import type { SecondFactors } from './permissions.js'
import { hasSecondFactor } from './permissions.js'

// no settings row means the community never turned it on
export const secondFactorRequired = async (
  db: DbClient,
  organizationId: string
): Promise<boolean> => {
  const [row] = await db
    .select()
    .from(organizationSettings)
    .where(eq(organizationSettings.organizationId, organizationId))
  return row?.requireSecondFactor ?? false
}

export const findSecondFactors = async (
  db: DbClient,
  userId: string
): Promise<SecondFactors> => {
  const [row] = await db
    .select({ twoFactor: user.twoFactorEnabled, passkeyId: passkey.id })
    .from(user)
    .leftJoin(passkey, eq(passkey.userId, user.id))
    .where(eq(user.id, userId))
    .limit(1)
  return { twoFactor: row?.twoFactor === true, passkey: !!row?.passkeyId }
}

// the community asks for a second factor and this member has none
export const isViewOnly = async (
  db: DbClient,
  userId: string,
  organizationId: string
): Promise<boolean> => {
  return (
    (await secondFactorRequired(db, organizationId)) &&
    !hasSecondFactor(await findSecondFactors(db, userId))
  )
}
