import { count, eq, member, passkey, user } from '@ormod/database'
import type { Handler } from '#lib/server.js'
import type { listSecondFactorsSchema } from './schemas.js'

export const listSecondFactors: Handler<
  typeof listSecondFactorsSchema
> = async (request) => {
  const rows = await request.server.db
    .select({
      memberId: member.id,
      twoFactor: user.twoFactorEnabled,
      passkeys: count(passkey.id),
    })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .leftJoin(passkey, eq(passkey.userId, user.id))
    .where(eq(member.organizationId, request.member.organizationId))
    .groupBy(member.id, user.id)
  return {
    items: rows.map((row) => {
      return {
        memberId: row.memberId,
        twoFactor: row.twoFactor === true,
        passkey: row.passkeys > 0,
      }
    }),
  }
}
