import { z } from 'zod'
import { NoContent, PgText } from '../../lib/schemas.js'

const Name = PgText.trim().min(1).max(100)

export const SetupBody = z.object({
  communityName: Name,
  name: Name,
  email: z.email().toLowerCase(),
  password: z.string().min(8).max(128),
})

export type SetupBody = z.output<typeof SetupBody>

export const completeSetupSchema = {
  body: SetupBody,
  response: { 204: NoContent },
}
