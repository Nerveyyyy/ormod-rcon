import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Heat } from '@/features/map/heat'
import { HeatPanel } from '@/features/map/heat-panel'
import type { World } from '@/features/map/world'
import { GRID_WORLD } from '@/features/map/world'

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
  places: [
    { x: 400, z: 100, value: 21_960 },
    { x: 100, z: 100, value: 600 },
  ],
}

const onPlace = vi.fn()

const show = (props: Partial<Parameters<typeof HeatPanel>[0]> = {}): void => {
  render(
    <HeatPanel
      kind="time"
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
}

afterEach(cleanup)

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
      kind,
      heat: {
        ...heat,
        kind,
        total: 1_400,
        places: [{ x: 400, z: 100, value: 1_200 }],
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
})
