import type { Rcon } from '../rcon.js'

export const PERMISSION_LEVELS = ['operator', 'admin', 'server'] as const

export type PermissionLevel = (typeof PERMISSION_LEVELS)[number]

export interface Ban {
  steamId: string
  reason: string
}

export interface BanList {
  bans: Ban[]
}

export interface Whitelist {
  whitelist: string[]
}

export interface Admin {
  steamId: string
  permission: PermissionLevel
}

export interface AdminList {
  admins: Admin[]
}

export const banCommands = (rcon: Pick<Rcon, 'send'>) => ({
  list: () => rcon.send<BanList>('getbans'),
  add: (steamId: string, reason: string) =>
    rcon.send<void>('ban', { steamId, reason }),
  remove: (steamId: string) => rcon.send<void>('unban', { steamId }),
})

export const whitelistCommands = (rcon: Pick<Rcon, 'send'>) => ({
  list: () => rcon.send<Whitelist>('getwhitelist'),
  add: (steamId: string) => rcon.send<void>('whitelist', { steamId }),
  remove: (steamId: string) => rcon.send<void>('removewhitelist', { steamId }),
})

export const adminCommands = (rcon: Pick<Rcon, 'send'>) => ({
  list: () => rcon.send<AdminList>('getadmins'),
  set: (steamId: string, level: PermissionLevel) =>
    rcon.send<void>('setpermissions', { steamId, permission: level }),
  remove: (steamId: string) =>
    rcon.send<void>('removepermissions', { steamId }),
})
