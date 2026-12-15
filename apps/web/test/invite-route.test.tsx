import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { signUpEmail, getSession, apiFn } = vi.hoisted(() => {
  return { signUpEmail: vi.fn(), getSession: vi.fn(), apiFn: vi.fn() }
})

vi.mock('@/lib/auth-client', async () => {
  const { mockAuthClient } = await import('./helpers/auth-client')
  return mockAuthClient({ signUp: { email: signUpEmail }, getSession })
})

vi.mock('@/features/auth/guards', () => {
  return { redirectIfSignedIn: vi.fn(), requireSession: vi.fn() }
})

vi.mock('@/lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/api')>()
  return { ...original, api: apiFn }
})

import { ApiError } from '@/lib/api'
import { routeTree } from '@/routeTree.gen'

const renderInvite = (): void => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ['/invite/inv%201'] }),
    context: { queryClient },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

describe('invite route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows the community and email and signs up with the invitation', async () => {
    apiFn.mockResolvedValue({ email: 'new@b.co', communityName: 'Wasteland' })
    signUpEmail.mockResolvedValue({ data: { user: {} }, error: null })
    getSession.mockResolvedValue({ data: null, error: null })
    renderInvite()

    expect(await screen.findByText('Join Wasteland')).toBeTruthy()
    expect(apiFn).toHaveBeenCalledWith('/api/invitations/inv%201')
    expect(screen.getByText('Create your account for new@b.co.')).toBeTruthy()
    const email = screen.getByLabelText('Email') as HTMLInputElement
    expect(email.value).toBe('new@b.co')
    expect(email.disabled).toBe(true)

    fireEvent.change(screen.getByLabelText('Your name'), {
      target: { value: 'Ann' },
    })
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password123' },
    })
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'password123' },
    })
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))

    await waitFor(() => {
      expect(signUpEmail).toHaveBeenCalledWith(
        { name: 'Ann', email: 'new@b.co', password: 'password123' },
        { body: { invitationId: 'inv 1' } }
      )
    })
  })

  describe('with a turnstile site key', () => {
    const renderWidget = vi.fn()

    beforeEach(() => {
      const meta = document.createElement('meta')
      meta.name = 'turnstile-site-key'
      meta.content = 'site-key'
      document.head.append(meta)
      window.turnstile = { render: renderWidget, remove: vi.fn() }
    })

    afterEach(() => {
      document.querySelector('meta[name="turnstile-site-key"]')?.remove()
      document.querySelector('script[src*="turnstile"]')?.remove()
      window.turnstile = undefined
    })

    it('waits for a token, sends it, and asks again after a failure', async () => {
      apiFn.mockResolvedValue({ email: 'new@b.co', communityName: 'Wasteland' })
      signUpEmail.mockResolvedValue({
        data: null,
        error: { status: 403, message: 'no', code: 'VERIFICATION_FAILED' },
      })
      renderInvite()
      await screen.findByText('Join Wasteland')
      const submit = screen.getByRole('button', {
        name: /create account/i,
      }) as HTMLButtonElement
      expect(submit.disabled).toBe(true)

      document
        .querySelector('script[src*="turnstile"]')
        ?.dispatchEvent(new Event('load'))
      await waitFor(() => {
        expect(renderWidget).toHaveBeenCalledOnce()
      })
      act(() => {
        renderWidget.mock.calls[0]?.[1].callback('token-1')
      })
      expect(submit.disabled).toBe(false)

      fireEvent.change(screen.getByLabelText('Your name'), {
        target: { value: 'Ann' },
      })
      for (const label of ['Password', 'Confirm password']) {
        fireEvent.change(screen.getByLabelText(label), {
          target: { value: 'password123' },
        })
      }
      fireEvent.click(submit)

      await waitFor(() => {
        expect(signUpEmail).toHaveBeenCalledWith(
          { name: 'Ann', email: 'new@b.co', password: 'password123' },
          {
            body: { invitationId: 'inv 1' },
            headers: { 'x-captcha-response': 'token-1' },
          }
        )
      })
      // a token works once
      await waitFor(() => {
        expect(renderWidget).toHaveBeenCalledTimes(2)
      })
      expect(submit.disabled).toBe(true)
    })
  })

  it('does not sign up when the passwords differ', async () => {
    apiFn.mockResolvedValue({ email: 'new@b.co', communityName: 'Wasteland' })
    renderInvite()
    await screen.findByText('Join Wasteland')

    fireEvent.change(screen.getByLabelText('Your name'), {
      target: { value: 'Ann' },
    })
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'password123' },
    })
    fireEvent.change(screen.getByLabelText('Confirm password'), {
      target: { value: 'different123' },
    })
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByText('The passwords do not match.')).toBeTruthy()
    expect(signUpEmail).not.toHaveBeenCalled()
  })

  it('shows the not-found card for a dead invitation', async () => {
    apiFn.mockRejectedValue(
      new ApiError(404, 'Not found', 'INVITATION_NOT_FOUND')
    )
    renderInvite()

    expect(
      await screen.findByText('This invite is no longer valid')
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: /go to sign in/i })).toBeTruthy()
  })
})
