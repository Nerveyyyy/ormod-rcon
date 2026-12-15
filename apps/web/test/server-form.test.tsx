import type { Server } from '@ormod/api/schemas/servers'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ServerForm } from '@/features/servers/server-form'
import { ApiError } from '@/lib/api'

const SERVER: Server = {
  id: 's1',
  name: 'Main',
  host: 'play.example.com',
  port: 7777,
  secure: true,
  enabled: true,
  maxPlayers: null,
  reportedName: null,
  reportedVersion: null,
  status: { state: 'online', lastError: null },
  role: 'manager',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

const change = (label: string | RegExp, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

const submit = (name: RegExp): void => {
  fireEvent.click(screen.getByRole('button', { name }))
}

const renderCreate = (onSubmit = vi.fn()) => {
  render(<ServerForm pending={false} error={undefined} onSubmit={onSubmit} />)
  return onSubmit
}

const fillValid = (): void => {
  change('Name', '  Main  ')
  change('Host', ' play.example.com ')
  change('Port', '7777')
  change('Password', 'secret')
}

describe('ServerForm', () => {
  it('blocks submit and shows field errors for an empty form', async () => {
    const onSubmit = renderCreate()
    submit(/^add server$/i)

    expect(await screen.findByText(/enter a name/i)).toBeDefined()
    expect(screen.getByText(/enter a host/i)).toBeDefined()
    expect(screen.getByText(/enter a port/i)).toBeDefined()
    expect(screen.getByText(/enter a password/i)).toBeDefined()
    expect(screen.getByLabelText('Name').getAttribute('aria-invalid')).toBe(
      'true'
    )
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it.each(['0', '70000', '', '1.5'])('rejects port %j', async (port) => {
    const onSubmit = renderCreate()
    fillValid()
    change('Port', port)
    submit(/^add server$/i)

    expect(await screen.findByText(/enter a port/i)).toBeDefined()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('requires a password on create', async () => {
    const onSubmit = renderCreate()
    fillValid()
    change('Password', '')
    submit(/^add server$/i)

    expect(await screen.findByText(/enter a password/i)).toBeDefined()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('sends the trimmed body with an integer port', async () => {
    const onSubmit = renderCreate()
    fillValid()
    fireEvent.click(screen.getByLabelText(/secure connection/i))
    submit(/^add server$/i)

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledOnce()
    })
    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Main',
      host: 'play.example.com',
      port: 7777,
      secure: true,
      enabled: true,
      password: 'secret',
    })
  })

  it('sends enabled off when the switch is turned off', async () => {
    const onSubmit = renderCreate()
    fillValid()
    fireEvent.click(screen.getByLabelText('Enabled'))
    submit(/^add server$/i)

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledOnce()
    })
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ enabled: false })
  })

  it('prefills in edit mode and sends no password when it is blank', async () => {
    const onSubmit = vi.fn()
    render(
      <ServerForm
        server={SERVER}
        pending={false}
        error={undefined}
        onSubmit={onSubmit}
      />
    )
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe(
      'Main'
    )
    expect(screen.getByText(/leave blank to keep/i)).toBeDefined()
    change('Name', 'Renamed')
    submit(/^save changes$/i)

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledOnce()
    })
    const body = onSubmit.mock.calls[0]?.[0] as Record<string, unknown>
    expect(body).toEqual({
      name: 'Renamed',
      host: 'play.example.com',
      port: 7777,
      secure: true,
      enabled: true,
    })
    expect('password' in body).toBe(false)
  })

  it('sends a password in edit mode when one is typed', async () => {
    const onSubmit = vi.fn()
    render(
      <ServerForm
        server={SERVER}
        pending={false}
        error={undefined}
        onSubmit={onSubmit}
      />
    )
    change('Password', 'new-secret')
    submit(/^save changes$/i)

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledOnce()
    })
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({
      password: 'new-secret',
    })
  })

  it('shows the mapped message for a duplicate server', () => {
    render(
      <ServerForm
        pending={false}
        error={new ApiError(409, 'raw', 'SERVER_EXISTS')}
        onSubmit={vi.fn()}
      />
    )
    expect(screen.getByRole('alert').textContent).toMatch(/already exists/i)
  })

  it('is read-only without a save button or password field', () => {
    render(
      <ServerForm
        server={SERVER}
        readOnly
        pending={false}
        error={undefined}
        onSubmit={vi.fn()}
      />
    )
    expect((screen.getByLabelText('Name') as HTMLInputElement).disabled).toBe(
      true
    )
    expect(screen.queryByLabelText('Password')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
