import { z } from 'zod'
import {
  listQuery,
  NoContent,
  Page,
  PgText,
  SteamId,
} from '../../lib/schemas.js'
import { AdminBody } from '../servers/_serverId/admins/schemas.js'
import {
  KickBody,
  MessageBody,
  TeleportBody,
} from '../servers/_serverId/players/schemas.js'
import {
  AnnounceBody,
  SettingValue,
  TimeBody,
  WeatherBody,
} from '../servers/_serverId/schemas.js'
import { WhitelistBody } from '../servers/_serverId/whitelist/schemas.js'
import { ServerIds } from '../servers/schemas.js'

const NoParams = z.object({}).default({})

// what runs, named after the matching server route, with the body it takes
export const ScheduleJob = z.discriminatedUnion('action', [
  z.object({ action: z.literal('announce'), params: AnnounceBody }),
  z.object({ action: z.literal('set_time'), params: TimeBody }),
  z.object({ action: z.literal('set_weather'), params: WeatherBody }),
  z.object({
    action: z.literal('update_settings'),
    params: z.object({
      setting: PgText.min(1).max(100),
      value: SettingValue,
    }),
  }),
  z.object({ action: z.literal('respawn_loot'), params: NoParams }),
  z.object({ action: z.literal('shutdown'), params: NoParams }),
  z.object({
    action: z.literal('message_player'),
    params: MessageBody.extend({ steamId: SteamId }),
  }),
  z.object({
    action: z.literal('kick_player'),
    params: KickBody.extend({ steamId: SteamId }),
  }),
  z.object({
    action: z.literal('teleport_player'),
    params: TeleportBody.extend({ steamId: SteamId }),
  }),
  z.object({ action: z.literal('add_to_whitelist'), params: WhitelistBody }),
  z.object({
    action: z.literal('remove_from_whitelist'),
    params: WhitelistBody,
  }),
  z.object({ action: z.literal('set_admin'), params: AdminBody }),
  z.object({
    action: z.literal('remove_admin'),
    params: z.object({ steamId: SteamId }),
  }),
])

export type ScheduleJob = z.output<typeof ScheduleJob>

// one run at a time, a cron pattern with an optional time zone, or a fixed
// interval. The service checks that the pattern and zone parse
const Timing = z.union([
  z.object({
    runAt: z.iso.datetime().refine((value) => {
      return Date.parse(value) > Date.now()
    }, 'must be in the future'),
    pattern: z.null().default(null),
    tz: z.null().default(null),
    everyMs: z.null().default(null),
  }),
  z.object({
    runAt: z.null().default(null),
    pattern: PgText.trim().min(1).max(100),
    tz: PgText.trim().min(1).max(64).nullable().default(null),
    everyMs: z.null().default(null),
  }),
  z.object({
    runAt: z.null().default(null),
    pattern: z.null().default(null),
    tz: z.null().default(null),
    everyMs: z.int().min(60_000),
  }),
])

const ScheduleFields = {
  name: PgText.trim().min(1).max(100),
  enabled: z.boolean(),
  serverIds: ServerIds,
}

export const Schedule = z
  .object({
    id: z.string(),
    name: z.string(),
    enabled: z.boolean(),
    serverIds: z.array(z.string()),
    pattern: z.string().nullable(),
    tz: z.string().nullable(),
    everyMs: z.int().nullable(),
    runAt: z.iso.datetime().nullable(),
    // null when disabled or a one-off that has run
    nextRunAt: z.iso.datetime().nullable(),
    createdByUserId: z.string().nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .and(ScheduleJob)

export type Schedule = z.output<typeof Schedule>

export const ListSchedulesQuery = listQuery({
  sort: ['name', 'createdAt'],
  defaultSort: 'name',
  filters: {},
})

export type ListSchedulesQuery = z.output<typeof ListSchedulesQuery>

export const SchedulePage = Page(Schedule)

export type SchedulePage = z.output<typeof SchedulePage>

export const ScheduleParams = z.object({ scheduleId: PgText })

export const CreateScheduleBody = z
  .object({
    ...ScheduleFields,
    enabled: ScheduleFields.enabled.default(true),
    serverIds: ScheduleFields.serverIds.default([]),
  })
  .and(ScheduleJob)
  .and(Timing)

export type CreateScheduleBody = z.output<typeof CreateScheduleBody>

// action and params change together, and so do the timing fields
const NoJobChange = z.object({
  action: z.never().optional(),
  params: z.never().optional(),
})
const NoTimingChange = z.object({
  runAt: z.never().optional(),
  pattern: z.never().optional(),
  tz: z.never().optional(),
  everyMs: z.never().optional(),
})

export const UpdateScheduleBody = z
  .object(ScheduleFields)
  .partial()
  .and(z.union([ScheduleJob, NoJobChange]))
  .and(z.union([Timing, NoTimingChange]))

export type UpdateScheduleBody = z.output<typeof UpdateScheduleBody>

export const listSchedulesSchema = {
  querystring: ListSchedulesQuery,
  response: { 200: SchedulePage },
}

export const createScheduleSchema = {
  body: CreateScheduleBody,
  response: { 201: Schedule },
}

export const getScheduleSchema = {
  params: ScheduleParams,
  response: { 200: Schedule },
}

export const updateScheduleSchema = {
  params: ScheduleParams,
  body: UpdateScheduleBody,
  response: { 200: Schedule },
}

export const deleteScheduleSchema = {
  params: ScheduleParams,
  response: { 204: NoContent },
}
