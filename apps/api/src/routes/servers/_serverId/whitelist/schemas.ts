import type { Whitelist } from 'ormod-rcon'
import { z } from 'zod'
import { NoContent, SteamId } from '../../../../lib/schemas.js'
import { PlayerParams, ServerParams } from '../../schemas.js'

export const WhitelistResponse = z.object({
  whitelist: z.array(z.string()),
}) satisfies z.ZodType<Whitelist>

export const WhitelistBody = z.object({ steamId: SteamId })

export const listWhitelistSchema = {
  params: ServerParams,
  response: { 200: WhitelistResponse },
}

export const addToWhitelistSchema = {
  params: ServerParams,
  body: WhitelistBody,
  response: { 204: NoContent },
}

export const removeFromWhitelistSchema = {
  params: PlayerParams,
  response: { 204: NoContent },
}
