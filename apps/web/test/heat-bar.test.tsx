import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HeatBar } from '@/features/map/heat-bar'
import type { HeatFilters } from '@/features/map/queries'

const filters: HeatFilters = {
  serverIds: undefined,
  kind: 'time',
  range: '24h',
  start: undefined,
  end: undefined,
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

  const date = (name: string): HTMLInputElement => {
    return screen.getByLabelText(name) as HTMLInputElement
  }

  it('starts a custom range on the last 7 days and drops it for a preset', () => {
    vi.useFakeTimers({ now: new Date('2026-12-27T15:00') })
    show()
    const period = screen.getByRole('combobox', { name: 'Period' })
    expect(screen.queryByLabelText('Start date')).toBeNull()
    fireEvent.change(period, { target: { value: 'custom' } })
    expect(onChange).toHaveBeenLastCalledWith({
      start: '2026-12-21',
      end: '2026-12-27',
    })
    cleanup()
    show({ start: '2026-12-21', end: '2026-12-27' })
    fireEvent.change(screen.getByRole('combobox', { name: 'Period' }), {
      target: { value: '30d' },
    })
    expect(onChange).toHaveBeenLastCalledWith({
      range: '30d',
      start: undefined,
      end: undefined,
    })
    vi.useRealTimers()
  })

  it('applies typed dates with the button only, 30 days at most', () => {
    vi.useFakeTimers({ now: new Date('2026-12-27T15:00') })
    show({ start: '2026-12-21', end: '2026-12-27' })
    expect(date('End date').max).toBe('2026-12-27')
    fireEvent.change(date('Start date'), { target: { value: '2026-10-01' } })
    expect(date('End date').max).toBe('2026-10-30')
    expect(date('End date').min).toBe('2026-10-01')
    fireEvent.change(date('Start date'), { target: { value: '' } })
    expect(date('End date').max).toBe('2026-12-27')
    expect(date('Start date').required).toBe(true)
    fireEvent.change(date('Start date'), { target: { value: '2026-10-01' } })
    fireEvent.change(date('End date'), { target: { value: '2026-10-05' } })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(onChange).toHaveBeenCalledWith({
      start: '2026-10-01',
      end: '2026-10-05',
    })
    vi.useRealTimers()
  })
})
