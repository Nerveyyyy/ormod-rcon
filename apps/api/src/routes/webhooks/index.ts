import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import {
  createWebhookSchema,
  deleteWebhookSchema,
  getWebhookSchema,
  listWebhooksSchema,
  testWebhookSchema,
  updateWebhookSchema,
} from './schemas.js'
import {
  createWebhook,
  deleteWebhook,
  getWebhook,
  listWebhooks,
  testWebhook,
  updateWebhook,
} from './service.js'

// create and update take the Discord webhook url, which carries its token, so
// they stay dashboard-only: no operationId, so no MCP tool
const webhooks: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { webhook: ['read'] } },
      schema: {
        operationId: 'listWebhooks',
        tags: ['webhooks'],
        summary: 'List webhook rules',
        ...listWebhooksSchema,
      },
    },
    listWebhooks
  )

  fastify.post(
    '',
    {
      config: {
        permissions: { webhook: ['create'] },
        audit: { action: 'webhook.create', target: 'id', label: 'name' },
      },
      schema: {
        tags: ['webhooks'],
        summary: 'Add a webhook rule',
        ...createWebhookSchema,
      },
    },
    createWebhook
  )

  fastify.get(
    '/:webhookId',
    {
      config: { permissions: { webhook: ['read'] } },
      schema: {
        operationId: 'getWebhook',
        tags: ['webhooks'],
        summary: 'Get a webhook rule',
        ...getWebhookSchema,
      },
    },
    getWebhook
  )

  fastify.patch(
    '/:webhookId',
    {
      config: {
        permissions: { webhook: ['update'] },
        audit: { action: 'webhook.update', target: 'webhookId', label: 'name' },
      },
      schema: {
        tags: ['webhooks'],
        summary: 'Update a webhook rule',
        ...updateWebhookSchema,
      },
    },
    updateWebhook
  )

  fastify.delete(
    '/:webhookId',
    {
      config: {
        permissions: { webhook: ['delete'] },
        audit: {
          action: 'webhook.delete',
          target: 'webhookId',
          label: 'name',
        },
      },
      schema: {
        operationId: 'deleteWebhook',
        tags: ['webhooks'],
        summary: 'Delete a webhook rule',
        ...deleteWebhookSchema,
      },
    },
    deleteWebhook
  )

  fastify.post(
    '/:webhookId/test',
    {
      config: {
        permissions: { webhook: ['update'] },
        audit: { action: 'webhook.send_test', target: 'webhookId' },
      },
      schema: {
        operationId: 'testWebhook',
        tags: ['webhooks'],
        summary: 'Send a test message to a webhook rule',
        ...testWebhookSchema,
      },
    },
    testWebhook
  )
}

export default webhooks
