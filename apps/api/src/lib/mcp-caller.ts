import { AsyncLocalStorage } from 'node:async_hooks'
import type { Auth } from '@ormod/auth'

export type McpCaller = Auth['$Infer']['Session']

// Set only while the MCP endpoint serves a verified token, so a network
// request can never carry it.
export const mcpCaller = new AsyncLocalStorage<McpCaller>()
