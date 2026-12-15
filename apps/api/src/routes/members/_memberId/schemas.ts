import { z } from 'zod'
import { NoContent, PgText } from '#lib/schemas.js'

export const MemberParams = z.object({
  memberId: PgText,
})

export const requirePasswordChangeSchema = {
  params: MemberParams,
  response: { 204: NoContent },
}
