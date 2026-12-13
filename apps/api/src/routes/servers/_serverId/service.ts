import type { Handler } from '../../../lib/server.js'
import type {
  getServerSettingsSchema,
  respawnLootSchema,
  sendAnnouncementSchema,
  setServerTimeSchema,
  setServerWeatherSchema,
  shutdownServerSchema,
  updateServerSettingsSchema,
} from './schemas.js'

export const sendAnnouncement: Handler<typeof sendAnnouncementSchema> = async (
  request,
  reply
) => {
  await request.rcon.server.announce(request.body.message)
  return reply.code(204).send()
}

export const getServerSettings: Handler<
  typeof getServerSettingsSchema
> = async (request) => {
  return request.rcon.server.settings()
}

export const updateServerSettings: Handler<
  typeof updateServerSettingsSchema
> = async (request, reply) => {
  const { server } = request.rcon
  for (const [setting, value] of Object.entries(request.body)) {
    await server.setSetting(setting, value)
  }
  return reply.code(204).send()
}

export const setServerTime: Handler<typeof setServerTimeSchema> = async (
  request,
  reply
) => {
  await request.rcon.server.setTime(request.body.time)
  return reply.code(204).send()
}

export const setServerWeather: Handler<typeof setServerWeatherSchema> = async (
  request,
  reply
) => {
  await request.rcon.server.setWeather(request.body.weather)
  return reply.code(204).send()
}

export const respawnLoot: Handler<typeof respawnLootSchema> = async (
  request,
  reply
) => {
  await request.rcon.server.respawnLoot()
  return reply.code(204).send()
}

export const shutdownServer: Handler<typeof shutdownServerSchema> = async (
  request,
  reply
) => {
  await request.rcon.server.shutdown()
  return reply.code(204).send()
}
