import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import {
  listAnticheatAlertsSchema,
  listChatSchema,
  listConnectionGapsSchema,
  listDeathsSchema,
  listGameAuditSchema,
  listServerTimelineSchema,
} from './schemas.js'
import {
  listAnticheatAlerts,
  listChat,
  listConnectionGaps,
  listDeaths,
  listGameAudit,
  listServerTimeline,
} from './service.js'

const logs: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '/chat',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listChat',
        tags: ['logs'],
        summary: 'List chat messages, newest first',
        ...listChatSchema,
      },
    },
    listChat
  )

  fastify.get(
    '/deaths',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listDeaths',
        tags: ['logs'],
        summary: 'List deaths, newest first',
        ...listDeathsSchema,
      },
    },
    listDeaths
  )

  fastify.get(
    '/alerts',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listAnticheatAlerts',
        tags: ['logs'],
        summary: 'List anticheat alerts, newest first',
        ...listAnticheatAlertsSchema,
      },
    },
    listAnticheatAlerts
  )

  fastify.get(
    '/game-audit',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listGameAudit',
        tags: ['logs'],
        summary: 'List kicks, bans and other in-game admin events',
        ...listGameAuditSchema,
      },
    },
    listGameAudit
  )

  fastify.get(
    '/gaps',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listConnectionGaps',
        tags: ['logs'],
        summary: 'List the times the panel lost the server connection',
        ...listConnectionGapsSchema,
      },
    },
    listConnectionGaps
  )

  fastify.get(
    '/timeline',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listServerTimeline',
        tags: ['logs'],
        summary: 'List chat, deaths, alerts, admin events and joins together',
        ...listServerTimelineSchema,
      },
    },
    listServerTimeline
  )
}

export default logs
