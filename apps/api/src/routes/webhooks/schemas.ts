import { z } from 'zod'
import { listQuery, NoContent, Page, PgText, PlayerFlag } from '#lib/schemas.js'
import { ServerIds } from '../servers/schemas.js'

const NoOptions = z.object({})

export const KindOptions = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('chat'),
    options: z.object({
      keywords: z.array(PgText.trim().min(1).max(50)).max(20).default([]),
    }),
  }),
  z.object({
    kind: z.literal('command'),
    options: z.object({
      commands: z
        .array(
          PgText.trim()
            .toLowerCase()
            .overwrite((value) => {
              return value.replace(/^\//, '')
            })
            .regex(/^\S+$/)
            .max(50)
        )
        .max(50)
        .default([]),
    }),
  }),
  z.object({
    kind: z.literal('death'),
    options: z.object({
      minDistance: z.number().min(0).optional(),
      headshotOnly: z.boolean().optional(),
    }),
  }),
  z.object({
    kind: z.literal('anticheat'),
    options: z.object({
      violations: z.array(PgText.min(1).max(100)).max(50).optional(),
    }),
  }),
  z.object({
    kind: z.literal('anticheat_burst'),
    options: z.object({
      count: z.int().min(2).max(1000),
      windowMinutes: z.int().min(1).max(1440),
    }),
  }),
  z.object({
    kind: z.literal('flagged_join'),
    options: z.object({ flags: z.array(PlayerFlag).min(1) }),
  }),
  z.object({
    kind: z.literal('moderation'),
    options: z.object({ bans: z.boolean(), kicks: z.boolean() }),
  }),
  z.object({ kind: z.literal('server_online'), options: NoOptions }),
  z.object({ kind: z.literal('server_offline'), options: NoOptions }),
  z.object({ kind: z.literal('restart'), options: NoOptions }),
  z.object({
    kind: z.literal('performance'),
    options: z.object({
      minFps: z.number().positive().max(1000),
      forSeconds: z.int().min(1).max(3600),
    }),
  }),
])

export type KindOptions = z.output<typeof KindOptions>

const DISCORD_HOSTS = new Set([
  'discord.com',
  'discordapp.com',
  'ptb.discord.com',
  'canary.discord.com',
])

// the url holds the webhook token and the api posts to it, so it must be a
// Discord webhook and nothing else
const isDiscordWebhook = (value: string): boolean => {
  const url = URL.parse(value)
  return (
    url !== null &&
    url.protocol === 'https:' &&
    DISCORD_HOSTS.has(url.hostname) &&
    url.port === '' &&
    url.username === '' &&
    url.password === '' &&
    url.pathname.startsWith('/api/webhooks/')
  )
}

const WebhookUrl = z.string().max(512).refine(isDiscordWebhook, {
  message: 'not a Discord webhook url',
})

const RuleFields = {
  name: PgText.trim().min(1).max(100),
  enabled: z.boolean(),
  serverIds: ServerIds,
}

export const Webhook = z
  .object({
    id: z.string(),
    name: z.string(),
    enabled: z.boolean(),
    serverIds: z.array(z.string()),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .and(KindOptions)

export type Webhook = z.output<typeof Webhook>

export const ListWebhooksQuery = listQuery({
  sort: ['createdAt', 'name'],
  defaultSort: 'createdAt',
  filters: {},
})

export type ListWebhooksQuery = z.output<typeof ListWebhooksQuery>

export const WebhookPage = Page(Webhook)

export type WebhookPage = z.output<typeof WebhookPage>

export const WebhookParams = z.object({ webhookId: PgText })

export const CreateWebhookBody = z
  .object({
    ...RuleFields,
    enabled: RuleFields.enabled.default(true),
    serverIds: RuleFields.serverIds.default([]),
    url: WebhookUrl,
  })
  .and(KindOptions)

export type CreateWebhookBody = z.output<typeof CreateWebhookBody>

// kind and options change together, a body with only one of them is refused
const NoKindChange = z.object({
  kind: z.never().optional(),
  options: z.never().optional(),
})

export const UpdateWebhookBody = z
  .object({ ...RuleFields, url: WebhookUrl })
  .partial()
  .and(z.union([KindOptions, NoKindChange]))

export type UpdateWebhookBody = z.output<typeof UpdateWebhookBody>

export const listWebhooksSchema = {
  querystring: ListWebhooksQuery,
  response: { 200: WebhookPage },
}

export const createWebhookSchema = {
  body: CreateWebhookBody,
  response: { 201: Webhook },
}

export const getWebhookSchema = {
  params: WebhookParams,
  response: { 200: Webhook },
}

export const updateWebhookSchema = {
  params: WebhookParams,
  body: UpdateWebhookBody,
  response: { 200: Webhook },
}

export const deleteWebhookSchema = {
  params: WebhookParams,
  response: { 200: Webhook },
}

export const testWebhookSchema = {
  params: WebhookParams,
  response: { 204: NoContent },
}
