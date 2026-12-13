import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

const never = vi.hoisted(() => {
  return (): Promise<never> => {
    return new Promise(() => {})
  }
})

vi.mock('@tanstack/react-router', () => {
  return {
    createFileRoute: () => {
      return (options: Record<string, unknown>): Record<string, unknown> => {
        return {
          options,
          useParams: () => {
            return { token: 't' }
          },
        }
      }
    },
    Link: ({ children }: { children: ReactNode }): ReactNode => {
      return children
    },
    useNavigate: (): (() => void) => {
      return () => {}
    },
    useLocation: (): { href: string } => {
      return { href: '/' }
    },
  }
})

vi.mock('@/features/oauth/queries', () => {
  return {
    oauthClientQueryOptions: () => {
      return { queryKey: ['oauth-client'], queryFn: never }
    },
    useConsent: (): Record<string, unknown> => {
      return { isSuccess: false, isPending: false, error: null }
    },
  }
})

import { OAuthConsent } from '@/features/oauth/oauth-consent'
import { wrap } from './helpers/wrap'

describe('OAuthConsent', () => {
  it('shows a loading card while the OAuth client is loading', () => {
    render(wrap(<OAuthConsent clientId="c" user="u@example.com" />))

    expect(screen.getByRole('status').textContent).toContain('Loading...')
  })
})
