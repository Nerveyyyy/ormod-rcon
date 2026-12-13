import type { ServerSettings } from 'ormod-rcon'
import { WEATHERS } from 'ormod-rcon'
import { z } from 'zod'
import { NoContent, PgText } from '../../../lib/schemas.js'
import { ServerParams } from '../schemas.js'

export const AnnounceBody = z.object({ message: PgText.min(1).max(500) })

// both reach the audit details, so their strings are PgText
export const SettingValue = z.union([PgText, z.number(), z.boolean()])

export const ServerSettingsBody = z
  .record(PgText.min(1).max(100), SettingValue)
  .refine((settings) => {
    return Object.keys(settings).length > 0
  }, 'no settings sent')

export const ServerSettingsResponse = z.record(
  z.string(),
  SettingValue
) satisfies z.ZodType<ServerSettings>

// HHMM on a 24-hour clock
export const TimeBody = z.object({
  time: z
    .int()
    .min(0)
    .max(2400)
    .refine((time) => {
      return time % 100 < 60
    }, 'minutes must be 00-59'),
})

export const WeatherBody = z.object({
  weather: z.enum(WEATHERS),
})

export const sendAnnouncementSchema = {
  params: ServerParams,
  body: AnnounceBody,
  response: { 204: NoContent },
}

export const getServerSettingsSchema = {
  params: ServerParams,
  response: { 200: ServerSettingsResponse },
}

export const updateServerSettingsSchema = {
  params: ServerParams,
  body: ServerSettingsBody,
  response: { 204: NoContent },
}

export const setServerTimeSchema = {
  params: ServerParams,
  body: TimeBody,
  response: { 204: NoContent },
}

export const setServerWeatherSchema = {
  params: ServerParams,
  body: WeatherBody,
  response: { 204: NoContent },
}

export const respawnLootSchema = {
  params: ServerParams,
  response: { 204: NoContent },
}

export const shutdownServerSchema = {
  params: ServerParams,
  response: { 204: NoContent },
}
