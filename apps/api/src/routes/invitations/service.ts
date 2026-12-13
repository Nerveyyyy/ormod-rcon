import { and, eq, gt, invitation, organization } from '@ormod/database'
import { InvitationNotFound } from '../../lib/errors.js'
import type { Handler } from '../../lib/server.js'
import type { getInvitationSchema } from './schemas.js'

export const getInvitation: Handler<typeof getInvitationSchema> = async (
  request
) => {
  const [row] = await request.server.db
    .select({ email: invitation.email, communityName: organization.name })
    .from(invitation)
    .innerJoin(organization, eq(organization.id, invitation.organizationId))
    .where(
      and(
        eq(invitation.id, request.params.invitationId),
        eq(invitation.status, 'pending'),
        gt(invitation.expiresAt, new Date())
      )
    )
  if (!row) throw new InvitationNotFound()
  return row
}
