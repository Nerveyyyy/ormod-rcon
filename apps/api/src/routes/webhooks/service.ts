import { randomUUIDv7 } from 'node:crypto'
import type { DbClient, SQL } from '@ormod/database'
import { and, eq, ilike, webhookRule } from '@ormod/database'
import { assertServers } from '../../lib/assert-server.js'
import { postToDiscord } from '../../lib/discord.js'
import { WebhookNotFound, WebhookTestFailed } from '../../lib/errors.js'
import { escapeLike, paginate } from '../../lib/paginate.js'
import type { Handler } from '../../lib/server.js'
import type {
  createWebhookSchema,
  deleteWebhookSchema,
  getWebhookSchema,
  KindOptions,
  listWebhooksSchema,
  testWebhookSchema,
  updateWebhookSchema,
  Webhook,
} from './schemas.js'

type Row = typeof webhookRule.$inferSelect

// the url stays in the database, it carries the webhook token
const toWebhook = (row: Row): Webhook => {
  return {
    id: row.id,
    name: row.name,
    enabled: row.enabled,
    serverIds: row.serverIds,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...({ kind: row.kind, options: row.options } as KindOptions),
  }
}

const ownRule = (organizationId: string, ruleId: string) => {
  return and(
    eq(webhookRule.id, ruleId),
    eq(webhookRule.organizationId, organizationId)
  )
}

const findRule = async (
  db: DbClient,
  organizationId: string,
  ruleId: string
): Promise<Row> => {
  const [row] = await db
    .select()
    .from(webhookRule)
    .where(ownRule(organizationId, ruleId))
  if (!row) throw new WebhookNotFound()
  return row
}

export const listWebhooks: Handler<typeof listWebhooksSchema> = async (
  request
) => {
  const { db } = request.server
  const query = request.query
  const filters: (SQL | undefined)[] = [
    eq(webhookRule.organizationId, request.member.organizationId),
  ]
  if (query.q) {
    filters.push(ilike(webhookRule.name, `%${escapeLike(query.q)}%`))
  }

  const { items, nextCursor } = await paginate(
    query,
    {
      sortColumns: {
        createdAt: webhookRule.createdAt,
        name: webhookRule.name,
      },
      idColumn: webhookRule.id,
      where: and(...filters),
    },
    ({ where, orderBy, limit }) => {
      return db
        .select()
        .from(webhookRule)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  return { items: items.map(toWebhook), nextCursor }
}

export const createWebhook: Handler<typeof createWebhookSchema> = async (
  request,
  reply
) => {
  const { db, encrypter } = request.server
  const { organizationId } = request.member
  const { url, ...body } = request.body
  await assertServers(db, organizationId, body.serverIds)
  const id = randomUUIDv7()
  const [row] = await db
    .insert(webhookRule)
    .values({
      ...body,
      id,
      organizationId,
      url: encrypter.encrypt(url, id),
    })
    .returning()
  return reply.code(201).send(toWebhook(row!))
}

export const getWebhook: Handler<typeof getWebhookSchema> = async (request) => {
  const { db } = request.server
  return toWebhook(
    await findRule(db, request.member.organizationId, request.params.webhookId)
  )
}

export const updateWebhook: Handler<typeof updateWebhookSchema> = async (
  request
) => {
  const { db, encrypter } = request.server
  const { organizationId } = request.member
  const { webhookId } = request.params
  const { url, ...body } = request.body
  const current = await findRule(db, organizationId, webhookId)
  if (body.serverIds) await assertServers(db, organizationId, body.serverIds)
  const values = {
    ...body,
    ...(url === undefined ? {} : { url: encrypter.encrypt(url, webhookId) }),
  }
  if (Object.keys(values).length === 0) {
    return toWebhook(current)
  }
  const [row] = await db
    .update(webhookRule)
    .set(values)
    .where(eq(webhookRule.id, webhookId))
    .returning()
  return toWebhook(row!)
}

export const deleteWebhook: Handler<typeof deleteWebhookSchema> = async (
  request,
  reply
) => {
  const rows = await request.server.db
    .delete(webhookRule)
    .where(ownRule(request.member.organizationId, request.params.webhookId))
    .returning({ id: webhookRule.id })
  if (!rows[0]) throw new WebhookNotFound()
  return reply.code(204).send()
}

export const testWebhook: Handler<typeof testWebhookSchema> = async (
  request,
  reply
) => {
  const { db, encrypter } = request.server
  const rule = await findRule(
    db,
    request.member.organizationId,
    request.params.webhookId
  )
  try {
    await postToDiscord(
      encrypter.decrypt(rule.url, rule.id),
      {
        title: 'Test message',
        description: `Webhook "${rule.name}" is connected.`,
        fields: [],
        at: new Date().toISOString(),
      },
      'ormod-rcon'
    )
  } catch {
    throw new WebhookTestFailed()
  }
  return reply.code(204).send()
}
