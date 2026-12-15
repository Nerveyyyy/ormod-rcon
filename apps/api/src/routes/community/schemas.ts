import { z } from 'zod'
import { FlagSettings, PgText } from '#lib/schemas.js'

export const Community = z.object({
  name: z.string(),
  slug: z.string(),
  logo: z.string().nullable(),
  ...FlagSettings.shape,
  requireSecondFactor: z.boolean(),
  // the caller has no second factor while the community requires one
  viewOnly: z.boolean(),
  // null while MCP is off
  mcpUrl: z.string().nullable(),
})

// no defaults here, a field left out of the PATCH stays as stored
const {
  newAccountDays,
  alertCount,
  alertWindowDays,
  watchIntervalMinutes,
  positionIntervalSeconds,
} = FlagSettings.shape

export const getCommunitySchema = {
  response: { 200: Community },
}

export const updateCommunitySchema = {
  body: z.object({
    name: PgText.trim().min(1).max(100).optional(),
    logo: z
      .url({ protocol: /^https$/ })
      .max(2048)
      .nullable()
      .optional(),
    newAccountDays: newAccountDays.unwrap().optional(),
    alertCount: alertCount.unwrap().optional(),
    alertWindowDays: alertWindowDays.unwrap().optional(),
    watchIntervalMinutes: watchIntervalMinutes.unwrap().optional(),
    positionIntervalSeconds: positionIntervalSeconds.unwrap().optional(),
    requireSecondFactor: z.boolean().optional(),
  }),
  response: { 200: Community },
}
