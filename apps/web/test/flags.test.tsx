import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { FlagChips } from '@/features/players/flags'

describe('FlagChips', () => {
  it('lists the worst flag first whatever the api order', () => {
    render(<FlagChips flags={['watched', 'vpn', 'game_bans']} />)
    expect(
      screen.getAllByText(/Watched|VPN|Game bans/).map((node) => {
        return node.textContent
      })
    ).toEqual(['Game bans', 'VPN', 'Watched'])
  })

  it('shows flags past the second as named icons in a compact row', () => {
    render(
      <FlagChips
        flags={['game_bans', 'vpn', 'new_account', 'private_profile']}
        compact
      />
    )
    expect(screen.getByLabelText('New account')).toBeDefined()
    expect(screen.getByLabelText('Private profile')).toBeDefined()
    expect(screen.queryByLabelText('VPN')).toBeNull()
  })
})

describe('FlagChips compact labels', () => {
  it('labels two flags up to four, then only the worst one', () => {
    const four = render(
      <FlagChips
        flags={['game_bans', 'vpn', 'new_account', 'watched']}
        compact
      />
    )
    expect(screen.getByText('VPN')).toBeDefined()
    expect(screen.getByLabelText('Watched')).toBeDefined()
    four.unmount()
    render(
      <FlagChips
        flags={[
          'game_bans',
          'vpn',
          'new_account',
          'private_profile',
          'watched',
        ]}
        compact
      />
    )
    expect(screen.getByText('Game bans')).toBeDefined()
    expect(screen.queryByText('VPN')).toBeNull()
    expect(screen.getByLabelText('VPN')).toBeDefined()
    expect(screen.getByLabelText('Watched')).toBeDefined()
  })
})
