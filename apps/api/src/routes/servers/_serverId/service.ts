import type { z } from 'zod'
import type { Handler } from '../../../app.js'
import type { ServerParams } from '../schemas.js'
import type {
  AnnounceBody,
  ServerSettingsBody,
  ServerSettingsResponse,
  TimeBody,
  WeatherBody,
} from './schemas.js'

type NoContent = { 204: z.ZodUndefined }

export const announce: Handler<{
  params: typeof ServerParams
  body: typeof AnnounceBody
  response: NoContent
}> = async (request, reply) => {
  await request.rcon.server.announce(request.body.message)
  return reply.code(204).send()
}

export const getServerSettings: Handler<{
  params: typeof ServerParams
  response: { 200: typeof ServerSettingsResponse }
}> = async (request) => {
  return request.rcon.server.settings()
}

export const updateServerSettings: Handler<{
  params: typeof ServerParams
  body: typeof ServerSettingsBody
  response: NoContent
}> = async (request, reply) => {
  const { server } = request.rcon
  for (const [setting, value] of Object.entries(request.body)) {
    await server.setSetting(setting, value)
  }
  return reply.code(204).send()
}

export const setServerTime: Handler<{
  params: typeof ServerParams
  body: typeof TimeBody
  response: NoContent
}> = async (request, reply) => {
  await request.rcon.server.setTime(request.body.time)
  return reply.code(204).send()
}

export const setServerWeather: Handler<{
  params: typeof ServerParams
  body: typeof WeatherBody
  response: NoContent
}> = async (request, reply) => {
  await request.rcon.server.setWeather(request.body.weather)
  return reply.code(204).send()
}

export const respawnLoot: Handler<{
  params: typeof ServerParams
  response: NoContent
}> = async (request, reply) => {
  await request.rcon.server.respawnLoot()
  return reply.code(204).send()
}

export const shutdownServer: Handler<{
  params: typeof ServerParams
  response: NoContent
}> = async (request, reply) => {
  await request.rcon.server.shutdown()
  return reply.code(204).send()
}
