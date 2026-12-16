import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HeatBar } from '@/features/map/heat-bar'
import type { HeatFilters } from '@/features/map/queries'

const filters: HeatFilters = {
  serverId: undefined,
  kind: 'time',
  range: '24h',
  steamId: undefined,
  hideStays: true,
  by: undefined,
}

const onChange = vi.fn()

const show = (next: Partial<HeatFilters> = {}): void => {
  render(<HeatBar filters={{ ...filters, ...next }} onChange={onChange} />)
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('HeatBar', () => {
  it('has a switch for the longest stays in Time spent only', () => {
    show()
    const toggle = screen.getByRole('switch', { name: 'Hide longest stays' })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    expect(toggle.getAttribute('aria-describedby')).not.toBeNull()
    fireEvent.click(toggle)
    expect(onChange).toHaveBeenCalledWith({ hideStays: false })
    cleanup()
    show({ kind: 'deaths' })
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('leaves out unique visitors for one player', () => {
    show()
    expect(screen.getByRole('radio', { name: 'Unique visitors' })).toBeDefined()
    cleanup()
    show({ steamId: '1' })
    expect(screen.queryByRole('radio', { name: 'Unique visitors' })).toBeNull()
  })
})
