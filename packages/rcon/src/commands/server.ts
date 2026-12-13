import type { Rcon } from '../rcon.js'

export const WEATHERS = [
  'cloudy',
  'stormy',
  'overcast',
  'sparse',
  'clear',
  'lightningstorm',
  'lightrain',
] as const

export type Weather = (typeof WEATHERS)[number]

export type ServerSettings = Record<string, string | number | boolean>

export interface ServerInfo {
  serverName: string
  version: string
  maxPlayers: number
  players: number
  connections: number
  uptimeMs: number
  serverTime: number
  fps: number
  frameMs: number
  frameMaxMs: number
  targetFps: number
  cpu: number
  memory: number
  monoHeap: number
  totalAllocated: number
  totalReserved: number
  gcCount: number
  entities: number
  networkObjects: number
  robots: number
  vehicles: number
  lastSaveMs: number
  day: number
  weather: Weather
}

export const serverCommands = (rcon: Pick<Rcon, 'send'>) => {
  return {
    info: () => {
      return rcon.send<ServerInfo>('serverinfo')
    },
    settings: () => {
      return rcon.send<ServerSettings>('getserversettings')
    },
    setSetting: (setting: string, value: string | number | boolean) => {
      return rcon.send<void>('setserversetting', {
        setting,
        value: String(value),
      })
    },
    announce: (message: string) => {
      return rcon.send<void>('announce', { message })
    },
    setTime: (time: number) => {
      return rcon.send<void>('settime', { time })
    },
    setWeather: (weather: Weather) => {
      return rcon.send<void>('setweather', { weather })
    },
    respawnLoot: () => {
      return rcon.send<void>('forcerespawnloot')
    },
    shutdown: () => {
      return rcon.send<void>('shutdown')
    },
    watchFrames: (enabled: boolean) => {
      return rcon.send<void>('watchframes', { enabled })
    },
  }
}
