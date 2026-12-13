import { AsyncLocalStorage } from 'node:async_hooks'
import type { Session } from '@ormod/auth'

export type McpCaller = Session

// Set only while the MCP endpoint serves a verified token, so a network
// request can never carry it.
export const mcpCaller = new AsyncLocalStorage<McpCaller>()

export const mcpResource = (publicUrl: string): string => {
  return new URL('/mcp', publicUrl).href
}
