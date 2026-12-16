import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { toast } = vi.hoisted(() => {
  return { toast: { success: vi.fn(), error: vi.fn() } }
})

vi.mock('sonner', () => {
  return { toast }
})

import { MapsSection } from '@/features/map/maps-section'
import { wrap } from './helpers/wrap'

const stored = {
  seed: '42',
  gameVersion: '1.0.0',
  size: 1_500_000,
  uploadedAt: '2026-12-01T10:00:00.000Z',
}

describe('MapsSection', () => {
  const fetchMock = vi.fn<typeof fetch>()
  const list = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    list.mockReturnValue([])
    vi.stubGlobal('fetch', fetchMock)
    // jsdom has no showModal
    HTMLDialogElement.prototype.showModal = function (): void {
      this.open = true
    }
    HTMLDialogElement.prototype.close = function (): void {
      this.open = false
    }
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const answer = (write: Response): void => {
    fetchMock.mockImplementation(async (_input, init) => {
      return init?.method === 'GET'
        ? Response.json({ items: list() })
        : write.clone()
    })
  }
  const pick = (): File => {
    const file = new File(['raw'], 'map.json.gz')
    fireEvent.change(document.querySelector('input[type=file]')!, {
      target: { files: [file] },
    })
    return file
  }

  it('sends the raw file and lists the map', async () => {
    answer(Response.json(stored))
    render(wrap(<MapsSection />))
    await screen.findByText('No maps yet.')
    list.mockReturnValue([stored])
    const file = pick()

    expect(await screen.findByText('Seed 42')).toBeDefined()
    expect(screen.getByText(/Game 1\.0\.0 · 1\.5 MB/)).toBeDefined()
    expect(toast.success).toHaveBeenCalledWith('Map uploaded.')
    const call = fetchMock.mock.calls.find(([, init]) => {
      return init?.method === 'PUT'
    })
    expect(call?.[0]).toBe('/api/maps')
    expect(call?.[1]).toMatchObject({
      headers: { 'content-type': 'application/gzip' },
      body: file,
    })
  })

  it('says when the file is not a map', async () => {
    answer(
      Response.json(
        { message: 'raw server text', code: 'MAP_FILE_INVALID' },
        { status: 400 }
      )
    )
    render(wrap(<MapsSection />))
    await screen.findByText('No maps yet.')
    pick()

    expect(
      await screen.findByText('That file is not a map the panel can read.')
    ).toBeDefined()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('asks before it removes a map', async () => {
    list.mockReturnValue([stored])
    answer(new Response(null, { status: 204 }))
    render(wrap(<MapsSection />))
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }))
    expect(screen.getByText('Remove the map for seed 42?')).toBeDefined()
    const buttons = screen.getAllByRole('button', { name: 'Remove' })
    fireEvent.click(buttons.at(-1)!)

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/maps/42',
        expect.objectContaining({ method: 'DELETE' })
      )
    })
  })
})
