import { z } from 'zod'
import { PgText } from '#lib/schemas.js'
import { SteamIdParams } from '#routes/players/schemas.js'

export const Mute = z.object({
  serverId: z.string(),
  mutedAt: z.iso.datetime(),
  reason: z.string().nullable(),
  source: z.enum(['panel', 'game']),
  mutedByUserId: z.string().nullable(),
})

export const MuteList = z.object({ items: z.array(Mute) })

export const MuteBody = z.object({
  // omitted or empty means every server the member can operate
  serverIds: z.array(PgText).max(500).optional(),
  reason: PgText.trim().max(200).optional(),
})

export const UnmuteBody = MuteBody.omit({ reason: true })

export const listMutesSchema = {
  params: SteamIdParams,
  response: { 200: MuteList },
}

export const mutePlayerSchema = {
  params: SteamIdParams,
  body: MuteBody,
  response: { 200: MuteList },
}

export const unmutePlayerSchema = {
  params: SteamIdParams,
  body: UnmuteBody,
  response: { 200: MuteList },
}
