import type { ScheduleJob } from '@ormod/api/schemas/schedules'
import { weatherLabel } from '@/features/servers/overview/server-dialogs'
import type { Weather } from '@/features/servers/queries'
import { dateTime } from '@/lib/time'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'
import type { Schedule, ScheduleAction, ScheduleBody } from './queries'

export const ACTIONS = [
  'announce',
  'set_time',
  'set_weather',
  'update_settings',
  'respawn_loot',
  'shutdown',
  'message_player',
  'kick_player',
  'teleport_player',
  'add_to_whitelist',
  'remove_from_whitelist',
  'set_admin',
  'remove_admin',
] as const satisfies readonly ScheduleAction[]

export type Need = 'operate' | 'manage' | 'shutdown'

// the server permission the matching manual route asks for
export const ACTION_NEEDS = {
  announce: 'operate',
  set_time: 'manage',
  set_weather: 'manage',
  update_settings: 'manage',
  respawn_loot: 'manage',
  shutdown: 'shutdown',
  message_player: 'operate',
  kick_player: 'operate',
  teleport_player: 'operate',
  add_to_whitelist: 'manage',
  remove_from_whitelist: 'manage',
  set_admin: 'manage',
  remove_admin: 'manage',
} satisfies Record<ScheduleAction, Need>

const ACTION_LABEL = {
  announce: m.automation_action_announce,
  set_time: m.automation_action_set_time,
  set_weather: m.automation_action_set_weather,
  update_settings: m.automation_action_update_settings,
  respawn_loot: m.automation_action_respawn_loot,
  shutdown: m.automation_action_shutdown,
  message_player: m.automation_action_message_player,
  kick_player: m.automation_action_kick_player,
  teleport_player: m.automation_action_teleport_player,
  add_to_whitelist: m.automation_action_add_to_whitelist,
  remove_from_whitelist: m.automation_action_remove_from_whitelist,
  set_admin: m.automation_action_set_admin,
  remove_admin: m.automation_action_remove_admin,
} satisfies Record<ScheduleAction, () => string>

export const actionLabel = (action: ScheduleAction): string => {
  return ACTION_LABEL[action]()
}

export const PERMISSION_LABEL = {
  operator: m.team_permission_operator,
  admin: m.team_permission_admin,
  server: m.team_permission_server,
} as const

export const PERMISSIONS = ['operator', 'admin', 'server'] as const

export const WEATHERS = [
  'clear',
  'sparse',
  'cloudy',
  'overcast',
  'lightrain',
  'stormy',
  'lightningstorm',
] as const satisfies readonly Weather[]

export const pad = (value: number): string => {
  return String(value).padStart(2, '0')
}

// 630 reads as 06:30
export const timeText = (hhmm: number): string => {
  return `${pad(Math.floor(hhmm / 100))}:${pad(hhmm % 100)}`
}

// "06:30" becomes 630, the game's HHMM
export const timeNumber = (text: string): number => {
  const [hours = '0', minutes = '0'] = text.split(':')
  return Number(hours) * 100 + Number(minutes)
}

// "true" and "false" are booleans, a number stays a number, the rest is text
export const settingValue = (text: string): string | number | boolean => {
  const trimmed = text.trim()
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  if (trimmed !== '' && Number.isFinite(Number(trimmed))) return Number(trimmed)
  return text
}

const MINUTE = 60_000

export const everyLabel = (everyMs: number): string => {
  const minutes = Math.round(everyMs / MINUTE)
  if (minutes % 1440 === 0) {
    const days = minutes / 1440
    return days === 1
      ? m.automation_every_day()
      : m.automation_every_days({ count: days })
  }
  if (minutes % 60 === 0) {
    const hours = minutes / 60
    return hours === 1
      ? m.automation_every_hour()
      : m.automation_every_hours({ count: hours })
  }
  return minutes === 1
    ? m.automation_every_minute()
    : m.automation_every_minutes({ count: minutes })
}

const weekday = (day: number, style: 'long' | 'short'): string => {
  // 2024-01-07 was a Sunday
  return new Intl.DateTimeFormat(getLocale(), {
    weekday: style,
    timeZone: 'UTC',
  }).format(Date.UTC(2024, 0, 7 + day))
}

const NUMBER = /^\d+$/

// 0-7 (both ends are Sunday), a list or a range, to the days it names
const daysOf = (field: string): number[] | null => {
  const days = new Set<number>()
  for (const part of field.split(',')) {
    const [from = '', to] = part.split('-')
    if (!NUMBER.test(from) || (to !== undefined && !NUMBER.test(to))) {
      return null
    }
    const last = to === undefined ? Number(from) : Number(to)
    if (Number(from) > 7 || last > 7 || last < Number(from)) return null
    for (let day = Number(from); day <= last; day++) days.add(day % 7)
  }
  return [...days].sort((a, b) => {
    return a - b
  })
}

// Plain words for the cron shapes people write most, null for the rest
export const cronWords = (pattern: string): string | null => {
  const fields = pattern.trim().split(/\s+/)
  if (fields.length !== 5) return null
  const [minute = '', hour = '', dom = '', month = '', dow = ''] = fields
  if (month !== '*') return null

  if (hour === '*' && dom === '*' && dow === '*') {
    if (minute === '*') return m.automation_every_minute()
    const step = /^\*\/(\d+)$/.exec(minute)
    if (step) return m.automation_every_minutes({ count: Number(step[1]) })
    if (NUMBER.test(minute)) {
      return Number(minute) === 0
        ? m.automation_every_hour()
        : m.automation_cron_hourly_at({ minute: Number(minute) })
    }
    return null
  }

  const hourStep = /^\*\/(\d+)$/.exec(hour)
  if (hourStep && minute === '0' && dom === '*' && dow === '*') {
    return m.automation_every_hours({ count: Number(hourStep[1]) })
  }

  if (!NUMBER.test(minute) || !NUMBER.test(hour)) return null
  if (Number(minute) > 59 || Number(hour) > 23) return null
  const time = `${pad(Number(hour))}:${pad(Number(minute))}`

  if (dom === '*' && dow === '*') return m.automation_cron_daily({ time })
  if (dom === '*') {
    const days = daysOf(dow)
    if (!days || days.length === 0) return null
    const key = days.join(',')
    if (key === '1,2,3,4,5') return m.automation_cron_weekdays({ time })
    if (key === '0,6') return m.automation_cron_weekends({ time })
    const names = days
      .map((day) => {
        return weekday(day, days.length === 1 ? 'long' : 'short')
      })
      .join(', ')
    return m.automation_cron_weekly({ days: names, time })
  }
  if (
    dow === '*' &&
    NUMBER.test(dom) &&
    Number(dom) >= 1 &&
    Number(dom) <= 31
  ) {
    return m.automation_cron_monthly({ day: Number(dom), time })
  }
  return null
}

export const timingWords = (schedule: Schedule): string => {
  if (schedule.runAt) {
    return m.automation_once({ when: dateTime(schedule.runAt) })
  }
  if (schedule.everyMs !== null) return everyLabel(schedule.everyMs)
  if (schedule.pattern) {
    const words = cronWords(schedule.pattern) ?? schedule.pattern
    return schedule.tz ? `${words} ${schedule.tz}` : words
  }
  return ''
}

export const jobWords = (job: ScheduleJob): string => {
  switch (job.action) {
    case 'announce':
      return m.automation_job_announce({ message: job.params.message })
    case 'set_time':
      return m.automation_job_set_time({ time: timeText(job.params.time) })
    case 'set_weather':
      return m.automation_job_set_weather({
        weather: weatherLabel(job.params.weather),
      })
    case 'update_settings':
      return m.automation_job_update_settings({
        setting: job.params.setting,
        value: String(job.params.value),
      })
    case 'respawn_loot':
      return m.automation_job_respawn_loot()
    case 'shutdown':
      return m.automation_job_shutdown()
    case 'message_player':
      return m.automation_job_message_player({
        steamId: job.params.steamId,
        message: job.params.message,
      })
    case 'kick_player':
      return m.automation_job_kick_player({ steamId: job.params.steamId })
    case 'teleport_player':
      return m.automation_job_teleport_player({
        steamId: job.params.steamId,
        to: 'steamId' in job.params.to ? job.params.to.steamId : '',
      })
    case 'add_to_whitelist':
      return m.automation_job_add_to_whitelist({ steamId: job.params.steamId })
    case 'remove_from_whitelist':
      return m.automation_job_remove_from_whitelist({
        steamId: job.params.steamId,
      })
    case 'set_admin':
      return m.automation_job_set_admin({
        steamId: job.params.steamId,
        permission: PERMISSION_LABEL[job.params.permission](),
      })
    case 'remove_admin':
      return m.automation_job_remove_admin({ steamId: job.params.steamId })
  }
}

export type Timing = 'once' | 'every' | 'cron'

export interface ScheduleValues {
  name: string
  enabled: boolean
  scope: 'all' | 'servers'
  serverIds: string[]
  action: ScheduleAction
  message: string
  time: string
  weather: string
  setting: string
  value: string
  steamId: string
  to: string
  permission: string
  reason: string
  timing: Timing
  runAt: string
  everyAmount: string
  everyUnit: 'minutes' | 'hours'
  pattern: string
  tz: string
}

export const browserZone = (): string => {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

export const timeZones = (): string[] => {
  return ['UTC', ...Intl.supportedValuesOf('timeZone')]
}

// an ISO instant as the local "2026-12-14T18:00" a datetime-local input holds
export const toLocalInput = (iso: string): string => {
  const date = new Date(iso)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export const emptyValues = (): ScheduleValues => {
  return {
    name: '',
    enabled: true,
    scope: 'all',
    serverIds: [],
    action: 'announce',
    message: '',
    time: '06:00',
    weather: 'clear',
    setting: '',
    value: '',
    steamId: '',
    to: '',
    permission: 'operator',
    reason: '',
    timing: 'every',
    runAt: '',
    everyAmount: '30',
    everyUnit: 'minutes',
    pattern: '',
    tz: browserZone(),
  }
}

export const toValues = (schedule: Schedule): ScheduleValues => {
  const values: ScheduleValues = {
    ...emptyValues(),
    name: schedule.name,
    enabled: schedule.enabled,
    scope: schedule.serverIds.length > 0 ? 'servers' : 'all',
    serverIds: schedule.serverIds,
    action: schedule.action,
  }
  switch (schedule.action) {
    case 'announce':
    case 'message_player':
      values.message = schedule.params.message
      break
    case 'set_time':
      values.time = timeText(schedule.params.time)
      break
    case 'set_weather':
      values.weather = schedule.params.weather
      break
    case 'update_settings':
      values.setting = schedule.params.setting
      values.value = String(schedule.params.value)
      break
    case 'set_admin':
      values.permission = schedule.params.permission
      break
  }
  if ('steamId' in schedule.params) values.steamId = schedule.params.steamId
  if (schedule.action === 'kick_player') {
    values.reason = schedule.params.reason ?? ''
  }
  if (
    schedule.action === 'teleport_player' &&
    'steamId' in schedule.params.to
  ) {
    values.to = schedule.params.to.steamId
  }

  if (schedule.runAt) {
    values.timing = 'once'
    values.runAt = toLocalInput(schedule.runAt)
  } else if (schedule.everyMs !== null) {
    values.timing = 'every'
    const minutes = Math.round(schedule.everyMs / MINUTE)
    const hours = minutes % 60 === 0
    values.everyUnit = hours ? 'hours' : 'minutes'
    values.everyAmount = String(hours ? minutes / 60 : minutes)
  } else {
    values.timing = 'cron'
    values.pattern = schedule.pattern ?? ''
    values.tz = schedule.tz ?? ''
  }
  return values
}

export const jobFromValues = (values: ScheduleValues): ScheduleJob => {
  const steamId = values.steamId.trim()
  switch (values.action) {
    case 'announce':
      return { action: 'announce', params: { message: values.message.trim() } }
    case 'set_time':
      return { action: 'set_time', params: { time: timeNumber(values.time) } }
    case 'set_weather':
      return {
        action: 'set_weather',
        params: { weather: values.weather as Weather },
      }
    case 'update_settings':
      return {
        action: 'update_settings',
        params: {
          setting: values.setting.trim(),
          value: settingValue(values.value),
        },
      }
    case 'respawn_loot':
      return { action: 'respawn_loot', params: {} }
    case 'shutdown':
      return { action: 'shutdown', params: {} }
    case 'message_player':
      return {
        action: 'message_player',
        params: { steamId, message: values.message.trim() },
      }
    case 'kick_player': {
      const reason = values.reason.trim()
      return {
        action: 'kick_player',
        params: reason ? { steamId, reason } : { steamId },
      }
    }
    case 'teleport_player':
      return {
        action: 'teleport_player',
        params: { steamId, to: { steamId: values.to.trim() } },
      }
    case 'add_to_whitelist':
      return { action: 'add_to_whitelist', params: { steamId } }
    case 'remove_from_whitelist':
      return { action: 'remove_from_whitelist', params: { steamId } }
    case 'set_admin':
      return {
        action: 'set_admin',
        params: {
          steamId,
          permission: values.permission as (typeof PERMISSIONS)[number],
        },
      }
    case 'remove_admin':
      return { action: 'remove_admin', params: { steamId } }
  }
}

type TimingBody = Pick<ScheduleBody, 'runAt' | 'pattern' | 'tz' | 'everyMs'>

// all four fields every time, so a patch replaces the old timing
export const timingFromValues = (values: ScheduleValues): TimingBody => {
  const none = { runAt: null, pattern: null, tz: null, everyMs: null }
  if (values.timing === 'once') {
    return { ...none, runAt: new Date(values.runAt).toISOString() }
  }
  if (values.timing === 'every') {
    const unit = values.everyUnit === 'hours' ? 60 : 1
    return { ...none, everyMs: Number(values.everyAmount) * unit * MINUTE }
  }
  return {
    ...none,
    pattern: values.pattern.trim(),
    tz: values.tz || null,
  }
}
