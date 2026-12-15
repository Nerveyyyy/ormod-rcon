import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { PlayerActionDialogs } from '@/features/servers/player-dialogs'
import { api } from '@/lib/api'
import { wrap } from './helpers/wrap'

vi.mock('@/lib/api', async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import('@/lib/api')>()),
    api: vi.fn(),
  }
})

beforeAll(() => {
  // jsdom has no modal dialogs
  HTMLDialogElement.prototype.showModal = function showModal(): void {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function close(): void {
    this.open = false
  }
})

afterEach(() => {
  vi.mocked(api).mockReset()
})

describe('unstick dialog', () => {
  it('moves the player only after a confirm', async () => {
    vi.mocked(api).mockResolvedValue(undefined)
    const onClose = vi.fn()
    render(
      wrap(
        <PlayerActionDialogs
          serverId="s1"
          target={{
            action: 'unstick',
            players: [{ steamId: '1', name: 'Crozy' }],
          }}
          online={[]}
          onClose={onClose}
        />
      )
    )
    expect(screen.getByText('Unstuck Crozy?')).toBeDefined()
    expect(api).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Unstuck' }))
    await waitFor(() => {
      expect(onClose).toHaveBeenCalled()
    })
    expect(api).toHaveBeenCalledWith(expect.stringContaining('/unstick'), {
      method: 'POST',
    })
  })
})
