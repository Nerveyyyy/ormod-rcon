import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import {
  getServerSettingsSchema,
  respawnLootSchema,
  sendAnnouncementSchema,
  setServerTimeSchema,
  setServerWeatherSchema,
  shutdownServerSchema,
  updateServerSettingsSchema,
} from './schemas.js'
import {
  getServerSettings,
  respawnLoot,
  sendAnnouncement,
  setServerTime,
  setServerWeather,
  shutdownServer,
  updateServerSettings,
} from './service.js'

const server: FastifyPluginAsyncZod = async (fastify) => {
  fastify.post(
    '/announcements',
    {
      config: {
        permissions: { server: ['operate'] },
        audit: { action: 'server.announce' },
      },
      schema: {
        operationId: 'sendAnnouncement',
        tags: ['servers'],
        summary: 'Announce a message to every player',
        ...sendAnnouncementSchema,
      },
    },
    sendAnnouncement
  )

  fastify.get(
    '/settings',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'getServerSettings',
        tags: ['servers'],
        summary: 'Get the game server settings',
        ...getServerSettingsSchema,
      },
    },
    getServerSettings
  )

  fastify.put(
    '/settings',
    {
      config: {
        permissions: { server: ['manage'] },
        audit: { action: 'server.update_settings' },
      },
      schema: {
        operationId: 'updateServerSettings',
        tags: ['servers'],
        summary: 'Change game server settings',
        ...updateServerSettingsSchema,
      },
    },
    updateServerSettings
  )

  fastify.post(
    '/time',
    {
      config: {
        permissions: { server: ['manage'] },
        audit: { action: 'server.set_time' },
      },
      schema: {
        operationId: 'setServerTime',
        tags: ['servers'],
        summary: 'Set the in-game time',
        ...setServerTimeSchema,
      },
    },
    setServerTime
  )

  fastify.post(
    '/weather',
    {
      config: {
        permissions: { server: ['manage'] },
        audit: { action: 'server.set_weather' },
      },
      schema: {
        operationId: 'setServerWeather',
        tags: ['servers'],
        summary: 'Set the weather',
        ...setServerWeatherSchema,
      },
    },
    setServerWeather
  )

  fastify.post(
    '/loot-respawn',
    {
      config: {
        permissions: { server: ['manage'] },
        audit: { action: 'server.respawn_loot' },
      },
      schema: {
        operationId: 'respawnLoot',
        tags: ['servers'],
        summary: 'Respawn all loot',
        ...respawnLootSchema,
      },
    },
    respawnLoot
  )

  fastify.post(
    '/shutdown',
    {
      config: {
        permissions: { server: ['shutdown'] },
        audit: { action: 'server.shutdown' },
      },
      schema: {
        operationId: 'shutdownServer',
        tags: ['servers'],
        summary: 'Shut the game server down',
        ...shutdownServerSchema,
      },
    },
    shutdownServer
  )
}

export default server
