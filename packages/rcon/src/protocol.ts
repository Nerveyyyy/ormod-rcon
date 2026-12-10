import { createHmac } from 'node:crypto'

export interface GameEvent {
  name: string
  [field: string]: unknown
}

export type ServerMessage =
  | { type: 'hello'; nonce: string }
  | { type: 'auth_ok'; serverName: string; version: string }
  | { type: 'pong'; serverTime: number }
  | { type: 'result'; id: string; success: true; data: unknown }
  | {
      type: 'result'
      id: string
      success: false
      error: { code: string; message: string }
    }
  | { type: 'event'; id: string; timestamp: string; event: GameEvent }

export type AuthOk = Extract<ServerMessage, { type: 'auth_ok' }>
export type CommandResult = Extract<ServerMessage, { type: 'result' }>
export type EventMessage = Extract<ServerMessage, { type: 'event' }>

export type ClientMessage =
  | { type: 'auth'; hash: string }
  | { type: 'ping' }
  | { type: 'command'; id: string; cmd: string; data?: object }

export const signNonce = (password: string, nonce: string): string => {
  return createHmac('sha256', password).update(nonce).digest('hex')
}

const isObject = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null
}

const isValidMessage = (
  message: Record<string, unknown>
): message is ServerMessage => {
  switch (message.type) {
    case 'hello':
      return typeof message.nonce === 'string'
    case 'auth_ok':
      return (
        typeof message.serverName === 'string' &&
        typeof message.version === 'string'
      )
    case 'pong':
      return typeof message.serverTime === 'number'
    case 'result': {
      if (typeof message.id !== 'string') return false
      if (message.success === true) return true
      const error = message.error
      return (
        message.success === false &&
        isObject(error) &&
        typeof error.code === 'string' &&
        typeof error.message === 'string'
      )
    }
    case 'event': {
      const event = message.event
      return (
        typeof message.id === 'string' &&
        typeof message.timestamp === 'string' &&
        isObject(event) &&
        typeof event.name === 'string'
      )
    }
    default:
      return false
  }
}

export const parseMessage = (raw: unknown): ServerMessage | null => {
  if (typeof raw !== 'string') return null
  try {
    const message: unknown = JSON.parse(raw)
    if (!isObject(message) || !isValidMessage(message)) return null
    return message
  } catch {
    // Unity can write NaN or Infinity, which JSON.parse rejects
    return null
  }
}
