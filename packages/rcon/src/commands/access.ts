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

export interface Mutelist {
  mutes: string[]
}

export interface Admin {
  steamId: string
  permission: PermissionLevel
}

export interface AdminList {
  admins: Admin[]
}

export const banCommands = (rcon: Pick<Rcon, 'send'>) => {
  return {
    list: () => {
      return rcon.send<BanList>('getbans')
    },
    add: (steamId: string, reason: string) => {
      return rcon.send<void>('ban', { steamId, reason })
    },
    remove: (steamId: string) => {
      return rcon.send<void>('unban', { steamId })
    },
  }
}

export const whitelistCommands = (rcon: Pick<Rcon, 'send'>) => {
  return {
    list: () => {
      return rcon.send<Whitelist>('getwhitelist')
    },
    add: (steamId: string) => {
      return rcon.send<void>('whitelist', { steamId })
    },
    remove: (steamId: string) => {
      return rcon.send<void>('removewhitelist', { steamId })
    },
  }
}

// the game keeps mutes in memory, so a restart clears them
export const muteCommands = (rcon: Pick<Rcon, 'send'>) => {
  return {
    list: () => {
      return rcon.send<Mutelist>('getmutes')
    },
    add: (steamId: string) => {
      return rcon.send<void>('mute', { steamId })
    },
    remove: (steamId: string) => {
      return rcon.send<void>('unmute', { steamId })
    },
  }
}

export const adminCommands = (rcon: Pick<Rcon, 'send'>) => {
  return {
    list: () => {
      return rcon.send<AdminList>('getadmins')
    },
    set: (steamId: string, level: PermissionLevel) => {
      return rcon.send<void>('setpermissions', { steamId, permission: level })
    },
    remove: (steamId: string) => {
      return rcon.send<void>('removepermissions', { steamId })
    },
  }
}
