import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { McpSection } from '@/features/account/mcp-section'
import { api } from '@/lib/api'
import { wrap } from './helpers/wrap'

vi.mock('@/lib/api', async (original) => {
  return { ...(await original<object>()), api: vi.fn() }
})

afterEach(cleanup)

describe('McpSection', () => {
  it('shows the address to add to an app', async () => {
    vi.mocked(api).mockResolvedValue({ mcpUrl: 'https://dash.example.com/mcp' })
    render(wrap(<McpSection />))
    expect(await screen.findByText('https://dash.example.com/mcp')).toBeTruthy()
  })

  it('says how to turn MCP on while it is off', async () => {
    vi.mocked(api).mockResolvedValue({ mcpUrl: null })
    render(wrap(<McpSection />))
    expect(await screen.findByText(/MCP_ENABLED=true/)).toBeTruthy()
  })
})
