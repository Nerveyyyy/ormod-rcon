import type { Vector3 } from './commands/players.js'
import type { DisconnectCode } from './errors.js'
import type { RconInfo } from './options.js'
import type { GameEvent, ServerMessage } from './protocol.js'

export type LeaveReason =
  | 'timeout'
  | 'kicked'
  | 'banned'
  | 'shutdown'
  | 'disconnected'

// frequency is empty when the player is offline
interface TeamEvent<N extends string> {
  name: N
  steamId: string
  leaderSteamId: string
  frequency: string
}

export interface Events {
  'player.join': {
    name: 'player.join'
    steamId: string
    displayName: string
    ip: string
    // the account that owns the game when it is family shared, else empty
    ownerSteamId: string
  }
  'player.leave': {
    name: 'player.leave'
    steamId: string
    displayName: string
    reason: LeaveReason
  }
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
  // a hit with a player on either side. Empty strings mean unknown, and
  // oldHP and newHP are -1 when the server never confirmed a client's hit.
  'player.hit': {
    name: 'player.hit'
    bulletId: number
    shooterSteamId: string
    shooter: string
    weapon: string
    shooterLocation: Vector3
    shooterLook: Vector3
    targetSteamId: string
    target: string
    targetLocation: Vector3
    hitLocation: string
    bulletType: string
    distance: number
    penetration: number
    oldHP: number
    newHP: number
  }
  'player.kick': { name: 'player.kick'; steamId: string; reason: string }
  'player.ban': { name: 'player.ban'; steamId: string; reason: string }
  'player.unban': { name: 'player.unban'; steamId: string; reason: string }
  'player.permission.change': {
    name: 'player.permission.change'
    steamId: string
    permission: string
  }
  'team.create': TeamEvent<'team.create'>
  'team.join': TeamEvent<'team.join'>
  'team.leave': TeamEvent<'team.leave'>
  // owner is true for the player who claimed the base, the first to enter
  // its code
  'base.auth': {
    name: 'base.auth'
    baseId: number
    steamId: string
    displayName: string
    location: Vector3
    owner: boolean
    poi: boolean
  }
  // cleared wipes the authorized list, destroyed is the claim tile broken.
  // Not sent for a base with no authorized players.
  'base.clear': {
    name: 'base.clear'
    baseId: number
    location: Vector3
    reason: 'cleared' | 'destroyed'
    poi: boolean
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

export type RconEvents = {
  [K in keyof Events]: [event: Events[K], timestamp: string, id: string]
} & {
  message: [message: ServerMessage]
  event: [event: GameEvent, timestamp: string, id: string]
  ready: [info: RconInfo]
  disconnect: [info: { code: DisconnectCode; reconnecting: boolean }]
}

// game events share the emitter with these, so a server event by one of these names is only sent as 'event'
export const RESERVED_EVENTS = new Set([
  'event',
  'message',
  'ready',
  'disconnect',
  'error',
  'newListener',
  'removeListener',
])
