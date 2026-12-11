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

export const serverCommands = (rcon: Pick<Rcon, 'send'>) => ({
  info: () => rcon.send<ServerInfo>('serverinfo'),
  settings: () => rcon.send<ServerSettings>('getserversettings'),
  setSetting: (setting: string, value: string | number | boolean) =>
    rcon.send<void>('setserversetting', { setting, value: String(value) }),
  announce: (message: string) => rcon.send<void>('announce', { message }),
  setTime: (time: number) => rcon.send<void>('settime', { time }),
  setWeather: (weather: Weather) => rcon.send<void>('setweather', { weather }),
  respawnLoot: () => rcon.send<void>('forcerespawnloot'),
  shutdown: () => rcon.send<void>('shutdown'),
  watchFrames: (enabled: boolean) =>
    rcon.send<void>('watchframes', { enabled }),
})
