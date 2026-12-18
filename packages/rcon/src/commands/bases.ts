import type { Rcon } from '../rcon.js'
import type { Vector3 } from './players.js'

export interface BaseEntry {
  baseId: number
  location: Vector3
  // false until the claim box is built
  active: boolean
  poi: boolean
  teamAllowed: boolean
  authorized: string[]
}

// only bases with at least one authorized player
export interface BaseList {
  bases: BaseEntry[]
}

export const baseCommands = (rcon: Pick<Rcon, 'send'>) => {
  return {
    list: () => {
      return rcon.send<BaseList>('getbases')
    },
  }
}
