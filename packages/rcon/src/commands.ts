import type {
  AdminList,
  BanList,
  CombatLog,
  Inventory,
  PartyList,
  PermissionLevel,
  PlayerData,
  PlayerList,
  ServerInfo,
  ServerSettings,
  Vector3,
  Weather,
  Whitelist,
} from './schema.js'

interface Sender {
  send<T>(cmd: string, data?: object): Promise<T>
}

export const serverCommands = (rcon: Sender) => ({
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

export const playerCommands = (rcon: Sender) => ({
  list: () => rcon.send<PlayerList>('getplayers'),
  get: (steamId: string) => rcon.send<PlayerData>('playerdata', { steamId }),
  inventory: (steamId: string) =>
    rcon.send<Inventory>('playerinv', { steamId }),
  party: (steamId?: string) => rcon.send<PartyList>('playerparty', { steamId }),
  combatLog: (steamId: string) =>
    rcon.send<CombatLog>('servercombatlog', { steamId }),
  message: (steamId: string, message: string) =>
    rcon.send<void>('privatemessage', { steamId, message }),
  kick: (steamId: string, reason?: string) =>
    rcon.send<void>('kick', { steamId, reason }),
  teleport: (steamId: string, to: string | Vector3) =>
    rcon.send<void>(
      'teleport',
      typeof to === 'string' ? { steamId, target: to } : { steamId, ...to }
    ),
})

export const banCommands = (rcon: Sender) => ({
  list: () => rcon.send<BanList>('getbans'),
  add: (steamId: string, reason: string) =>
    rcon.send<void>('ban', { steamId, reason }),
  remove: (steamId: string) => rcon.send<void>('unban', { steamId }),
})

export const whitelistCommands = (rcon: Sender) => ({
  list: () => rcon.send<Whitelist>('getwhitelist'),
  add: (steamId: string) => rcon.send<void>('whitelist', { steamId }),
  remove: (steamId: string) => rcon.send<void>('removewhitelist', { steamId }),
})

export const adminCommands = (rcon: Sender) => ({
  list: () => rcon.send<AdminList>('getadmins'),
  set: (steamId: string, level: PermissionLevel) =>
    rcon.send<void>('setpermissions', { steamId, permission: level }),
  remove: (steamId: string) =>
    rcon.send<void>('removepermissions', { steamId }),
})
