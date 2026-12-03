export interface Vector3 {
  x: number
  y: number
  z: number
}

export type PermissionLevel = 'operator' | 'admin' | 'server'

export type Weather =
  | 'cloudy'
  | 'stormy'
  | 'overcast'
  | 'sparse'
  | 'clear'
  | 'lightningstorm'
  | 'lightrain'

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
  permission: string
}

export interface AdminList {
  admins: Admin[]
}

export interface PlayerEntry {
  steamId: string
  displayName: string
  ip: string
  location: Vector3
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
  weather: string
}

export interface Events {
  'player.join': {
    name: 'player.join'
    steamId: string
    displayName: string
    ip: string
  }
  'player.leave': { name: 'player.leave'; steamId: string; displayName: string }
  'player.death': {
    name: 'player.death'
    steamId: string
    location: Vector3
    cause: string
    killerSteamId: string
    killerName: string
    killer: string
    weapon: string
    distance: number
    headshot: boolean
  }
  'player.chat': {
    name: 'player.chat'
    steamId: string
    displayName: string
    channel: string
    message: string
  }
  'player.kick': { name: 'player.kick'; steamId: string; reason: string }
  'player.ban': { name: 'player.ban'; steamId: string; reason: string }
  'player.unban': { name: 'player.unban'; steamId: string; reason: string }
  'player.permission.change': {
    name: 'player.permission.change'
    steamId: string
    permission: string
  }
  'anticheat.alert': {
    name: 'anticheat.alert'
    steamId: string
    violation: string
    location: Vector3
  }
  'server.save': { name: 'server.save'; durationMs: number }
  'server.shutdown': { name: 'server.shutdown' }
  'server.setting.change': {
    name: 'server.setting.change'
    setting: string
    value: string
  }
  'server.command.executed': {
    name: 'server.command.executed'
    steamId: string
    command: string
  }
  'server.frames': {
    name: 'server.frames'
    start: number
    frame: number
    cpu: number
    // each entry is one frame time in microseconds
    frames: number[]
  }
}
