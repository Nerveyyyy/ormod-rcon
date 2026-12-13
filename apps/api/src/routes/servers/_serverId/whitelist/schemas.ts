import type { Whitelist } from 'ormod-rcon'
import { STEAM_ID } from 'ormod-rcon'
import { z } from 'zod'
import { ServerParams } from '../../schemas.js'

const SteamId = z.string().regex(STEAM_ID, 'not a SteamID64')

export const WhitelistResponse = z.object({
  whitelist: z.array(z.string()),
}) satisfies z.ZodType<Whitelist>

export const WhitelistBody = z.object({ steamId: SteamId })

export const WhitelistEntryParams = ServerParams.extend({ steamId: SteamId })
