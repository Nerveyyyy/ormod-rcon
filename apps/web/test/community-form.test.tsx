import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { apiFn } = vi.hoisted(() => {
  return { apiFn: vi.fn() }
})

vi.mock('@/lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/api')>()
  return { ...original, api: apiFn }
})

vi.mock('sonner', () => {
  return { toast: { success: vi.fn(), error: vi.fn() } }
})

vi.mock('@tanstack/react-router', async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import('@tanstack/react-router')>()),
    Link: ({ to, children }: { to: string; children: React.ReactNode }) => {
      return <a href={to}>{children}</a>
    },
    useBlocker: () => {
      return { status: 'idle' }
    },
  }
})

import { CommunityForm } from '@/features/community/community-form'
import { ApiError } from '@/lib/api'
import { wrap } from './helpers/wrap'

const community = {
  name: 'Ormod',
  slug: 'ormod',
  logo: null,
  newAccountDays: 30,
  alertCount: 3,
  alertWindowDays: 7,
  watchIntervalMinutes: 15,
  positionIntervalSeconds: 10,
  requireSecondFactor: false,
  viewOnly: false,
  mcpUrl: null,
}

describe('CommunityForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('links an owner without a second factor to their account', async () => {
    apiFn.mockRejectedValue(
      new ApiError(409, 'raw server text', 'OWN_SECOND_FACTOR_MISSING')
    )
    render(
      wrap(<CommunityForm community={community} canEditIdentity canEdit />)
    )
    fireEvent.click(screen.getByRole('switch', { name: /require 2fa/i }))
    fireEvent.click(await screen.findByRole('button', { name: /save/i }))

    await waitFor(() => {
      expect(apiFn).toHaveBeenCalledWith('/api/community', {
        method: 'PATCH',
        body: { requireSecondFactor: true },
      })
    })
    const link = await screen.findByRole('link', {
      name: /go to your account/i,
    })
    expect(link.getAttribute('href')).toBe('/account')
  })

  it('sends the save interval as a number', async () => {
    apiFn.mockResolvedValue({ ...community, positionIntervalSeconds: 30 })
    render(
      wrap(<CommunityForm community={community} canEditIdentity canEdit />)
    )
    fireEvent.change(screen.getByLabelText(/save interval/i), {
      target: { value: '30' },
    })
    fireEvent.click(await screen.findByRole('button', { name: /save/i }))

    await waitFor(() => {
      expect(apiFn).toHaveBeenCalledWith('/api/community', {
        method: 'PATCH',
        body: { positionIntervalSeconds: 30 },
      })
    })
  })

  it('rejects a save interval of 301', async () => {
    render(
      wrap(<CommunityForm community={community} canEditIdentity canEdit />)
    )
    fireEvent.change(screen.getByLabelText(/save interval/i), {
      target: { value: '301' },
    })
    expect(
      await screen.findByText('Enter 0, or a number from 1 to 300.')
    ).toBeTruthy()
  })
})
