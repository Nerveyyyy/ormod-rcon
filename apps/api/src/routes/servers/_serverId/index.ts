import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { z } from 'zod'
import { ServerParams } from '../schemas.js'
import {
  AnnounceBody,
  ServerSettingsBody,
  ServerSettingsResponse,
  TimeBody,
  WeatherBody,
} from './schemas.js'
import {
  announce,
  getServerSettings,
  respawnLoot,
  setServerTime,
  setServerWeather,
  shutdownServer,
  updateServerSettings,
} from './service.js'

const NoContent = { 204: z.undefined() }

const serverActions: FastifyPluginAsyncZod = async (fastify) => {
  fastify.post(
    '/announcements',
    {
      config: {
        permissions: { server: ['operate'] },
        audit: { action: 'server.announce' },
      },
      schema: {
        operationId: 'announce',
        tags: ['servers'],
        summary: 'Announce a message to every player',
        params: ServerParams,
        body: AnnounceBody,
        response: NoContent,
      },
    },
    announce
  )

  fastify.get(
    '/settings',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'getServerSettings',
        tags: ['servers'],
        summary: 'Get the game server settings',
        params: ServerParams,
        response: { 200: ServerSettingsResponse },
      },
    },
    getServerSettings
  )

  fastify.put(
    '/settings',
    {
      config: {
        permissions: { server: ['manage'] },
        audit: { action: 'server.settings.update' },
      },
      schema: {
        operationId: 'updateServerSettings',
        tags: ['servers'],
        summary: 'Change game server settings',
        params: ServerParams,
        body: ServerSettingsBody,
        response: NoContent,
      },
    },
    updateServerSettings
  )

  fastify.post(
    '/time',
    {
      config: {
        permissions: { server: ['manage'] },
        audit: { action: 'server.time' },
      },
      schema: {
        operationId: 'setServerTime',
        tags: ['servers'],
        summary: 'Set the in-game time',
        params: ServerParams,
        body: TimeBody,
        response: NoContent,
      },
    },
    setServerTime
  )

  fastify.post(
    '/weather',
    {
      config: {
        permissions: { server: ['manage'] },
        audit: { action: 'server.weather' },
      },
      schema: {
        operationId: 'setServerWeather',
        tags: ['servers'],
        summary: 'Set the weather',
        params: ServerParams,
        body: WeatherBody,
        response: NoContent,
      },
    },
    setServerWeather
  )

  fastify.post(
    '/loot-respawn',
    {
      config: {
        permissions: { server: ['manage'] },
        audit: { action: 'server.loot_respawn' },
      },
      schema: {
        operationId: 'respawnLoot',
        tags: ['servers'],
        summary: 'Respawn all loot',
        params: ServerParams,
        response: NoContent,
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
        params: ServerParams,
        response: NoContent,
      },
    },
    shutdownServer
  )
}

export default serverActions
