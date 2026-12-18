import type { Rcon } from '../rcon.js'

export const STEAM_ID = /^\d{17}$/

export interface Vector3 {
  x: number
  y: number
  z: number
}

export interface PlayerEntry {
  steamId: string
  displayName: string
  ip: string
  location: Vector3
  look: Vector3
  // 0 when on foot
  vehicleId: number
  // false while loading, with no name, ip or look yet
  ready: boolean
}

export interface PlayerList {
  players: PlayerEntry[]
}

export interface PlayerData {
  steamId: string
  displayName: string
  location: Vector3
  health: number
  isDead: boolean
  xp: number
  money: number
  temperature: number
  food: number
  maxFood: number
  water: number
  maxWater: number
  skills: string[]
  blueprints: string[]
}

export interface InventoryTag {
  key: string
  value: string
}

export interface InventoryNode {
  entityId: number
  itemId: string
  parentId: number
  slot: number
  tags: InventoryTag[]
}

export interface Inventory {
  steamId: string
  nodes: InventoryNode[]
}

export interface PartyMember {
  steamId: string
  displayName: string
}

export interface Party {
  leaderSteamId: string
  members: PartyMember[]
}

export interface PartyList {
  parties: Party[]
}

export interface CombatLog {
  steamId: string
  lines: string[]
}

export const playerCommands = (rcon: Pick<Rcon, 'send'>) => {
  return {
    list: () => {
      return rcon.send<PlayerList>('getplayers')
    },
    get: (steamId: string) => {
      return rcon.send<PlayerData>('playerdata', { steamId })
    },
    inventory: (steamId: string) => {
      return rcon.send<Inventory>('playerinv', { steamId })
    },
    party: (steamId?: string) => {
      return rcon.send<PartyList>('playerparty', { steamId })
    },
    combatLog: (steamId: string) => {
      return rcon.send<CombatLog>('servercombatlog', { steamId })
    },
    message: (steamId: string, message: string) => {
      return rcon.send<void>('privatemessage', { steamId, message })
    },
    kick: (steamId: string, reason?: string) => {
      return rcon.send<void>('kick', { steamId, reason })
    },
    teleport: (steamId: string, to: string | Vector3) => {
      return rcon.send<void>(
        'teleport',
        typeof to === 'string' ? { steamId, target: to } : { steamId, ...to }
      )
    },
  }
}
