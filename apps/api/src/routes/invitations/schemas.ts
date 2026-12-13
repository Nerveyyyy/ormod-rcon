import { z } from 'zod'
import { PgText } from '../../lib/schemas.js'

export const Invitation = z.object({
  email: z.string(),
  communityName: z.string(),
})

export type Invitation = z.output<typeof Invitation>

export const getInvitationSchema = {
  params: z.object({ invitationId: PgText }),
  response: { 200: Invitation },
}
