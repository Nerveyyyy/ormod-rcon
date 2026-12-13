import type { ServerSettings } from 'ormod-rcon'
import { WEATHERS } from 'ormod-rcon'
import { z } from 'zod'

export const AnnounceBody = z.object({ message: z.string().min(1).max(500) })

const SettingValue = z.union([z.string(), z.number(), z.boolean()])

export const ServerSettingsBody = z
  .record(z.string().min(1).max(100), SettingValue)
  .refine((settings) => Object.keys(settings).length > 0, 'no settings sent')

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
    .refine((time) => time % 100 < 60, 'minutes must be 00-59'),
})

export const WeatherBody = z.object({
  weather: z.enum(WEATHERS),
})
