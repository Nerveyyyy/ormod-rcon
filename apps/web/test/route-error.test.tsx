import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const { invalidate } = vi.hoisted(() => {
  return { invalidate: vi.fn() }
})

vi.mock('@tanstack/react-router', async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import('@tanstack/react-router')>()),
    useRouter: () => {
      return { invalidate }
    },
  }
})

import { RouteError } from '@/components/layout/route-error'
import { ApiError } from '@/lib/api'

describe('RouteError', () => {
  it('shows the mapped message and invalidates the router on retry', () => {
    render(<RouteError error={new ApiError(503, 'raw')} reset={vi.fn()} />)

    expect(
      screen.getByText(
        'The server is busy or restarting. Try again in a moment.'
      )
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(invalidate).toHaveBeenCalledOnce()
  })
})
