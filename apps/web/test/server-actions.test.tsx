import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { wrap } from './helpers/wrap'

const allowed = vi.hoisted(() => {
  return { value: [] as string[] }
})

vi.mock('@/features/auth/permissions', () => {
  return {
    useServerCan: (
      _serverId: string,
      permissions: { server?: string[] }
    ): boolean => {
      return (permissions.server ?? []).every((action) => {
        return allowed.value.includes(action)
      })
    },
  }
})

import { ServerActions } from '@/features/servers/overview/server-actions'

const renderActions = (): void => {
  render(wrap(<ServerActions serverId="s1" serverName="Brazen EU1" />))
}

describe('ServerActions', () => {
  beforeEach(() => {
    allowed.value = []
  })

  it('shows nothing to a member', () => {
    renderActions()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('keeps shut down from an admin', () => {
    allowed.value = ['operate', 'manage']
    renderActions()
    expect(screen.getByRole('button', { name: 'Announce' })).toBeTruthy()
    expect(
      screen.getByRole('menuitem', { name: 'Set time', hidden: true })
    ).toBeTruthy()
    expect(
      screen.queryByRole('menuitem', { name: 'Shut down', hidden: true })
    ).toBeNull()
  })

  it('gives the owner shut down, last and in red', () => {
    allowed.value = ['operate', 'manage', 'shutdown']
    renderActions()
    const items = screen.getAllByRole('menuitem', { hidden: true })
    expect(items.at(-1)?.textContent).toBe('Shut down')
    expect(items.at(-1)?.className).toContain('text-bad')
  })
})
