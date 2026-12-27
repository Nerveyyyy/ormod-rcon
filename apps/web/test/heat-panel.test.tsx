import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Heat } from '@/features/map/heat'
import { HeatPanel } from '@/features/map/heat-panel'
import type { HeatFilters } from '@/features/map/queries'
import type { World } from '@/features/map/world'
import { GRID_WORLD } from '@/features/map/world'
import { wrap } from './helpers/wrap'

vi.mock('@tanstack/react-router', () => {
  return {
    Link: ({ children }: { children: ReactNode }): ReactNode => {
      return <a href="/x">{children}</a>
    },
  }
})

const world: World = {
  ...GRID_WORLD,
  grid: false,
  towns: [{ name: 'Alder', x: 100, z: 100, size: 100 }],
  plots: [
    { name: 'Farm', x: 100, z: 100, outline: [], buildings: [] },
    { name: 'Sawmill', x: 400, z: 100, outline: [], buildings: [] },
  ],
}

const heat: Heat = {
  kind: 'time',
  seed: '42',
  servers: 1,
  every: 1,
  cell: 20,
  cols: 1,
  squares: new Float32Array(1),
  picture: new Uint8Array(9),
  total: 36_000,
  hidden: null,
  reasons: [],
  reasonsAt: new Map(),
  places: [
    { x: 400, z: 100, value: 21_960, stay: null },
    { x: 100, z: 100, value: 600, stay: null },
  ],
}

const onPlace = vi.fn()
const onFilters = vi.fn()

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

const show = (props: Partial<Parameters<typeof HeatPanel>[0]> = {}): void => {
  render(
    wrap(
      <HeatPanel
        filters={filters}
        onFilters={onFilters}
        heat={heat}
        stale={false}
        error={null}
        onRetry={vi.fn()}
        world={world}
        servers={1}
        status={undefined}
        onPlace={onPlace}
        {...props}
      />
    )
  )
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('HeatPanel', () => {
  it('lists the places with their value and flies to the one clicked', () => {
    show()
    expect(screen.getByRole('heading').textContent).toBe(
      'Where time is spent10.0 h'
    )
    const rows = screen.getAllByRole('button')
    expect(
      rows.map((row) => {
        return row.textContent
      })
    ).toEqual(['Sawmill6.1 hNear Alder', 'Farm10 minAlder'])
    fireEvent.click(rows[0]!)
    expect(onPlace).toHaveBeenCalledWith(400, 100)
  })

  it.each([
    ['deaths', 'Deadliest places1,400', 'Sawmill1,200Near Alder'],
    ['visitors', 'Most visited places1,400 players', 'Sawmill1,200Near Alder'],
  ] as const)('counts %s', (kind, heading, row) => {
    show({
      filters: { ...filters, kind },
      heat: {
        ...heat,
        kind,
        total: 1_400,
        places: [{ x: 400, z: 100, value: 1_200, stay: null }],
      },
    })
    expect(screen.getByRole('heading').textContent).toBe(heading)
    expect(screen.getByRole('button').textContent).toBe(row)
  })

  it('says when nothing happened', () => {
    show({ heat: { ...heat, total: 0, places: [] } })
    expect(screen.getByText('No player time in this period.')).toBeDefined()
  })

  it('needs a map file for places', () => {
    show({ world: GRID_WORLD, heat: { ...heat, places: [] } })
    expect(
      screen.getByText('Places need a map file for this world.')
    ).toBeDefined()
  })

  it('says what was left out', () => {
    show({ heat: { ...heat, every: 3, servers: 2 }, servers: 4 })
    expect(
      screen.getByText('Counted from one saved position in 3.')
    ).toBeDefined()
    expect(
      screen.getByText('2 of 4 servers, the others are on another world.')
    ).toBeDefined()
  })

  it('says what the longest stays took out', () => {
    show({ heat: { ...heat, hidden: { players: 24, seconds: 171_360 } } })
    expect(
      screen.getByText(
        'Left out 47.6 h: the longest stay of 24 players. Safezones always count.'
      )
    ).toBeDefined()
  })

  it('adds the typical stay to a row', () => {
    show({
      filters: { ...filters, kind: 'visitors' },
      heat: {
        ...heat,
        kind: 'visitors',
        places: [
          { x: 400, z: 100, value: 9, stay: 540 },
          { x: 100, z: 100, value: 4, stay: 20 },
        ],
      },
    })
    const rows = screen.getAllByRole('button')
    expect(rows[0]!.textContent).toContain('Near Alder · usually 9 min')
    expect(rows[1]!.textContent).toContain('Alder · usually under 1 min')
  })

  it('shows why a player search failed', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('down'))
    show()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ab' } })
    expect(
      await screen.findByRole('alert', {}, { timeout: 3_000 })
    ).toBeDefined()
  })

  describe('causes', () => {
    const deaths: Heat = {
      ...heat,
      kind: 'deaths',
      total: 9,
      reasons: [
        { cell: 0, by: 'machine', what: 'hunter', count: 4 },
        { cell: 1, by: 'machine', what: 'turret', count: 1 },
        { cell: 0, by: 'world', what: 'Fall', count: 3 },
        { cell: 0, by: 'player', what: 'mp5_ref', count: 1 },
      ],
    }
    const pick = { ...filters, kind: 'deaths' } as const

    it('lists the categories with their count, the most first, and no chips', () => {
      show({ filters: pick, heat: deaths })
      const groups = screen.getAllByRole('button', {
        name: /Mechs and turrets|Surroundings|Other players|Themselves/,
      })
      expect(
        groups.map((group) => {
          return group.textContent
        })
      ).toEqual(['Mechs and turrets5', 'Surroundings3', 'Other players1'])
      expect(screen.queryByRole('button', { name: /^Hunter/ })).toBeNull()
      expect(screen.queryByText(/mostly/)).toBeNull()
    })

    it('picks a category and lets go of it when clicked again', () => {
      show({ filters: pick, heat: deaths })
      fireEvent.click(screen.getByRole('button', { name: /^Surroundings/ }))
      expect(onFilters).toHaveBeenLastCalledWith({ by: 'world' })
    })

    it('marks the picked category and clears it', () => {
      show({ filters: { ...pick, by: 'world' }, heat: deaths })
      const world = screen.getByRole('button', { name: /^Surroundings/ })
      expect(world.getAttribute('aria-pressed')).toBe('true')
      fireEvent.click(world)
      expect(onFilters).toHaveBeenLastCalledWith({ by: undefined })
    })
  })

  it('shows the one player picked and lets go of them', async () => {
    show({ filters: { ...filters, steamId: '7656119' } })
    fireEvent.click(
      await screen.findByRole('button', { name: 'Show everyone' })
    )
    expect(onFilters).toHaveBeenCalledWith({ steamId: undefined })
  })
})
