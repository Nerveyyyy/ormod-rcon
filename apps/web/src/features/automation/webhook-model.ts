import type { KindOptions } from '@ormod/api/schemas/webhooks'
import type { PlayerFlag } from '@/features/players/queries'
import { m } from '@/paraglide/messages.js'
import type { Webhook, WebhookKind } from './queries'
import type { Scope } from './server-picker'

export const KINDS = [
  'chat',
  'death',
  'anticheat',
  'anticheat_burst',
  'flagged_join',
  'moderation',
  'server_online',
  'server_offline',
  'restart',
  'performance',
  'command',
] as const satisfies readonly WebhookKind[]

const KIND_LABEL = {
  chat: m.automation_kind_chat,
  death: m.automation_kind_death,
  anticheat: m.automation_kind_anticheat,
  anticheat_burst: m.automation_kind_anticheat_burst,
  flagged_join: m.automation_kind_flagged_join,
  moderation: m.automation_kind_moderation,
  server_online: m.automation_kind_server_online,
  server_offline: m.automation_kind_server_offline,
  restart: m.automation_kind_restart,
  performance: m.automation_kind_performance,
  command: m.automation_kind_command,
} satisfies Record<WebhookKind, () => string>

export const kindLabel = (kind: WebhookKind): string => {
  return KIND_LABEL[kind]()
}

export const FLAGS = [
  'game_bans',
  'shared_ip_with_banned',
  'shared_base_with_banned',
  'anticheat',
  'vpn',
  'new_account',
  'private_profile',
  'watched',
] as const satisfies readonly PlayerFlag[]

export interface WebhookValues {
  name: string
  enabled: boolean
  scope: Scope
  serverIds: string[]
  url: string
  kind: WebhookKind
  keywords: string[]
  commands: string[]
  minDistance: string
  headshotOnly: boolean
  violations: string[]
  count: string
  windowMinutes: string
  flags: string[]
  bans: boolean
  kicks: boolean
  minFps: string
  forSeconds: string
}

export const emptyValues = (): WebhookValues => {
  return {
    name: '',
    enabled: true,
    scope: 'all',
    serverIds: [],
    url: '',
    kind: 'chat',
    keywords: [],
    commands: [],
    minDistance: '',
    headshotOnly: false,
    violations: [],
    count: '5',
    windowMinutes: '10',
    flags: [],
    bans: true,
    kicks: true,
    minFps: '30',
    forSeconds: '60',
  }
}

export const toValues = (webhook: Webhook): WebhookValues => {
  const values: WebhookValues = {
    ...emptyValues(),
    name: webhook.name,
    enabled: webhook.enabled,
    scope: webhook.serverIds.length > 0 ? 'servers' : 'all',
    serverIds: webhook.serverIds,
    kind: webhook.kind,
  }
  switch (webhook.kind) {
    case 'chat':
      values.keywords = webhook.options.keywords
      break
    case 'command':
      values.commands = webhook.options.commands
      break
    case 'death':
      values.minDistance = String(webhook.options.minDistance ?? '')
      values.headshotOnly = webhook.options.headshotOnly ?? false
      break
    case 'anticheat':
      values.violations = webhook.options.violations ?? []
      break
    case 'anticheat_burst':
      values.count = String(webhook.options.count)
      values.windowMinutes = String(webhook.options.windowMinutes)
      break
    case 'flagged_join':
      values.flags = webhook.options.flags
      break
    case 'moderation':
      values.bans = webhook.options.bans
      values.kicks = webhook.options.kicks
      break
    case 'performance':
      values.minFps = String(webhook.options.minFps)
      values.forSeconds = String(webhook.options.forSeconds)
      break
  }
  return values
}

// the kind with only its own options, the rest of the form is ignored
export const kindFromValues = (values: WebhookValues): KindOptions => {
  switch (values.kind) {
    case 'chat':
      return { kind: 'chat', options: { keywords: values.keywords } }
    case 'command':
      return { kind: 'command', options: { commands: values.commands } }
    case 'death': {
      const minDistance = values.minDistance.trim()
      return {
        kind: 'death',
        options: {
          ...(minDistance === '' ? {} : { minDistance: Number(minDistance) }),
          ...(values.headshotOnly ? { headshotOnly: true } : {}),
        },
      }
    }
    case 'anticheat':
      return {
        kind: 'anticheat',
        options:
          values.violations.length > 0 ? { violations: values.violations } : {},
      }
    case 'anticheat_burst':
      return {
        kind: 'anticheat_burst',
        options: {
          count: Number(values.count),
          windowMinutes: Number(values.windowMinutes),
        },
      }
    case 'flagged_join':
      return {
        kind: 'flagged_join',
        options: { flags: values.flags as PlayerFlag[] },
      }
    case 'moderation':
      return {
        kind: 'moderation',
        options: { bans: values.bans, kicks: values.kicks },
      }
    case 'performance':
      return {
        kind: 'performance',
        options: {
          minFps: Number(values.minFps),
          forSeconds: Number(values.forSeconds),
        },
      }
    case 'server_online':
    case 'server_offline':
    case 'restart':
      return { kind: values.kind, options: {} }
  }
}

const DISCORD_HOSTS = new Set([
  'discord.com',
  'discordapp.com',
  'ptb.discord.com',
  'canary.discord.com',
])

// the same test the api applies to the url
export const isDiscordWebhook = (value: string): boolean => {
  const url = URL.parse(value)
  return (
    value.length <= 512 &&
    url !== null &&
    url.protocol === 'https:' &&
    DISCORD_HOSTS.has(url.hostname) &&
    url.port === '' &&
    url.username === '' &&
    url.password === '' &&
    url.pathname.startsWith('/api/webhooks/')
  )
}
